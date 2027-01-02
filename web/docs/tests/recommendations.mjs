import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const model = load("features/discover/model", { "../applications/posting-identity": load("features/applications/posting-identity") });
const { extractSkills, skillList, parseProfile, savedProfile, matchJob, rankJobs, experienceOf, requiredYears, recommendationSearch, matchesRole } = load("features/discover/recommendations", { "./model": model });
const { boundedPdf, readPdfText, pdfLimit } = load("features/discover/pdf-text");

test("recognizes technology aliases and boundaries without substring collisions", () => {
  const skills=extractSkills("Salesforce Developer: Apex, Lightning Web Components, SOQL, Flow Builder, JavaScript, C++, C#, REST APIs, PostgreSQL. Go to the office.");
  for(const value of ["Salesforce","Apex","LWC","SOQL","Salesforce Flow","JavaScript","C++","C#","REST APIs","PostgreSQL"]) assert.ok(skills.includes(value),value);
  for(const value of ["Java","SQL","Go"]) assert.ok(!skills.includes(value),value);
  assert.deepEqual(skillList("lwc, Lightning Web Components, Apex, APEX, My Custom Skill"),["LWC","Apex","My Custom Skill"]);
  assert.deepEqual(extractSkills("Custom CRM, Javascripting",["Custom CRM"]),["Custom CRM"]);
});
test("profile validates bounds and ignores extra private data", () => {
  const profile=parseProfile({skills:["Apex","SOQL","apex","x".repeat(49)],role:" Engineer ",location:"India",mode:"Remote",experience:"Entry",resumeText:"PRIVATE",salary:100});
  assert.deepEqual(profile,{skills:["Apex","SOQL"],role:"Engineer",location:"India",mode:"Remote",experience:"Entry"});
  assert.equal(savedProfile("broken").skills.length,0);
  assert.equal(skillList(Array.from({length:100},(_,i)=>"Skill "+i)).length,60);
});
test("coverage reflects recognized mentions, preference signals are separate, missing descriptions stay unscored", () => {
  const profile=parseProfile({skills:["Apex","LWC"],role:"Developer",location:"Ahmedabad",mode:"Remote",experience:"Entry"});
  const job={id:"a",role:"Junior Developer",description:"Apex and Lightning Web Components plus Python",location:"Ahmedabad",mode:"Remote"};
  const match=matchJob(job,profile);
  assert.equal(match.score,67);
  assert.deepEqual(match.matched,["Apex","LWC"]); assert.deepEqual(match.unconfirmed,["Python"]);
  assert.equal(match.signals.length,4);
  assert.equal(matchJob({...job,description:""},profile).score,null);
  assert.equal(matchJob({...job,role:"Apex Developer",description:"Apply now"},profile).score,null);
  assert.equal(matchJob(job,parseProfile({})).score,null);
  assert.equal(experienceOf("Software Engineer"),"Unknown");
  assert.equal(experienceOf("Senior Engineer"),"Senior");
  const jobs=[{...job,id:"b",description:"Python"},{...job,id:"a"}];
  assert.equal(rankJobs(jobs,profile,false,"Entry")[0].job.id,"a");
  assert.equal(rankJobs(jobs,profile,false,"Senior").length,0);
  assert.equal(rankJobs([{...job,id:"x",role:"Chef",description:"Food",location:"London",mode:"On-site"}],profile,true,"").length,0);
});
test("PDF bytes are bounded and real text extraction returns skills from a synthetic document", async () => {
  const stream="BT /F1 18 Tf 20 700 Td (Salesforce Apex LWC SOQL) Tj ET";
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"];
  let body="%PDF-1.7\n";
  const offsets=objects.map((object,index)=>{const offset=body.length;body+=(index+1)+" 0 obj\n"+object+"\nendobj\n";return String(offset).padStart(10,"0")+" 00000 n \n";});
  const start=body.length;
  body+="xref\n0 6\n0000000000 65535 f \n"+offsets.join("")+"trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n"+start+"\n%%EOF\n";
  const bytes=await boundedPdf(new Response(body));
  const task=getDocument({data:bytes,verbosity:0,useSystemFonts:false,disableFontFace:true,useWasm:false,enableXfa:false,stopAtErrors:true});
  try {
    const result=await readPdfText(task);
    assert.equal(result.limited,false);
    assert.deepEqual(extractSkills(result.text),["Salesforce","Apex","LWC","SOQL"]);
  } finally { await task.destroy(); }
  await assert.rejects(()=>boundedPdf(new Response("not a PDF")));
  await assert.rejects(()=>boundedPdf(new Response(new Uint8Array(pdfLimit+1))));
});

test("signed extraction authorizes only current non-recovery owner and bounded private paths", async () => {
  const owner="00000000-0000-4000-8000-000000000001", id="00000000-0000-4000-8000-000000000002";
  let context, recovery=false, row={storage_path:owner+"/"+id+".pdf",size_bytes:1000}, signed=0, match;
  const client={from(table){assert.equal(table,"resumes");return {select(fields){assert.equal(fields,"storage_path, size_bytes");return {match(value){match=value;return {maybeSingle:async()=>({data:row,error:null})}}}}}},
    storage:{from(bucket){assert.equal(bucket,"resumes");return {createSignedUrl:async(path,ttl)=>{signed++;assert.equal(path,owner+"/"+id+".pdf");assert.equal(ttl,60);return {data:{signedUrl:"https://example.invalid/signed"},error:null}}}}}};
  const {resumeExtractionLink}=load("server/resume-actions",{
    "node:crypto":{}, "next/cache":{}, "./resumes":{}, "./auth":{getAccountContext:async()=>context},
    "./recovery":{hasRecovery:async()=>recovery},
    "@/features/resumes/model":{bucket:"resumes",maxBytes:pdfLimit,ownedPath:(path,user)=>path.startsWith(user+"/"),
      resumeId:{safeParse:value=>({success:value===id})}}
  });
  assert.ok((await resumeExtractionLink(id)).error);
  context={client,user:{id:owner}};recovery=true;
  assert.ok((await resumeExtractionLink(id)).error);
  recovery=false;
  assert.ok((await resumeExtractionLink("bad")).error);
  row=null;assert.ok((await resumeExtractionLink(id)).error);
  row={storage_path:id+"/other.pdf",size_bytes:100};assert.ok((await resumeExtractionLink(id)).error);
  row={storage_path:owner+"/"+id+".pdf",size_bytes:pdfLimit+1};assert.ok((await resumeExtractionLink(id)).error);
  assert.equal(signed,0);
  row.size_bytes=1000;
  assert.deepEqual(await resumeExtractionLink(id),{url:"https://example.invalid/signed"});
  assert.deepEqual(match,{id,user_id:owner,deleting:false});
  assert.equal(signed,1);
});

test("Salesforce career matching ranks relevant titles ahead of one-skill false positives", () => {
  const profile = parseProfile({ skills: ["Salesforce", "Apex", "LWC", "SQL"], role: "Salesforce Developer", location: "Ahmedabad India", experience: "Entry" });
  const base = { id: "a", role: "Junior Salesforce Developer", description: "Apex and LWC", location: "Ahmedabad, Gujarat, India" };
  const finance = { ...base, id: "finance", role: "Accounts Receivable Coordinator Virtual Assistant", location: "Germany", description: "SQL" };
  const senior = { ...base, id: "senior", role: "Senior Salesforce Developer" };
  const trainee = { ...base, id: "trainee", role: "Salesforce Trainee", location: "Ahmedabad" };
  assert.equal(matchJob(finance, profile).score, 100);
  assert.equal(matchJob(finance, profile).relevant, false);
  assert.equal(matchJob(finance, profile).evidence, false);
  assert.equal(matchJob(base, profile).relevant, true);
  assert.equal(matchJob(senior, profile).relevant, false);
  assert.equal(matchJob(trainee, profile).relevant, true);
  assert.equal(matchJob({ ...base, role: "Salesforce Admin Intern" }, profile).relevant, false);
  assert.equal(rankJobs([finance, senior, trainee, base], profile, true, "").length, 2);
  assert.equal(rankJobs([finance, senior, trainee, base], profile, false, "")[0].match.relevant, true);
  assert.equal(matchJob({ ...base, location: "Switzerland", mode: "Remote" }, profile).relevant, false);
});

test("explicit minimum experience overrides optimistic titles, not optional or unrelated years", () => {
  for (const [description, expected] of [
    ["Experience: 0–2 years", 0], ["Minimum 3 years of Salesforce development experience.", 3],
    ["2+ years of professional experience required", 2], ["Minimum 5 years of experience preferred", null],
    ["We have been in business for 10 years", null], ["Experience: 2.5 years", null],
    ["Experience: 5-3 years", null], ["Minimum 3 years of experience. At least 5 years of relevant experience.", 5],
  ]) assert.equal(requiredYears(description), expected, description);
  const profile = parseProfile({role:"Salesforce Developer", skills:["Salesforce","Apex","LWC"], location:"India", experience:"Entry"});
  const job = {id:"junior",role:"Junior SFDC Engineer",description:"Apex and LWC",location:"Bangalore"};
  assert.equal(matchJob(job,profile).tier,"strong");
  const incompatible = matchJob({...job,description:"Apex and LWC. Minimum 3 years of experience."},profile);
  assert.equal(incompatible.relevant,false);
  assert.equal(incompatible.criteria.find(c=>c.label==="Preferred experience").state,"different");
  assert.equal(matchJob({...job,role:"Salesforce Developer"},profile).tier,"review");
  assert.equal(matchJob({...job,description:"Apex only"},profile).tier,"review");
  assert.equal(matchJob({...job,location:"Switzerland",mode:"Remote"},profile).tier,"other");
  assert.equal(matchJob({...job,location:""},profile).relevant,false);
  assert.equal(matchJob({...job,description:"Apex LWC Python Java SQL React"},profile).tier,"review");
});

test("role and location aliases remain conservative and source-independent", () => {
  assert.ok(matchesRole("Junior SFDC Engineer","Salesforce Developer"));
  assert.ok(matchesRole("Front-end Engineer","Frontend Developer"));
  assert.ok(!matchesRole("Salesforce Admin Intern","Salesforce Developer"));
  assert.ok(!extractSkills("Cash flows and SQL").includes("Salesforce Flow"));
  assert.ok(extractSkills("SFDC flows").includes("Salesforce Flow"));
  assert.ok(model.matchesLocation("Bangalore","Bengaluru, Karnataka, India"));
  assert.ok(model.matchesLocation("Ahmedabad","Ahmedabad, India"));
  assert.ok(!model.matchesLocation("Bangalore Germany","India"));
  assert.ok(!model.matchesLocation("Remote","India"));
  assert.ok(!model.matchesLocation("constructor","India"));
  const profile=parseProfile({role:"Salesforce Developer",skills:["Salesforce","Apex","LWC"],location:"India",experience:"Entry"});
  const jobs=[
    {id:"jooble",origin:"Jooble",role:"Accounts Assistant",description:"Salesforce",location:"India"},
    {id:"lever",origin:"Lever",role:"Salesforce Engineer",description:"Apex and LWC",location:"India"},
    {id:"himalayas",origin:"Himalayas",role:"Junior SFDC Developer",description:"Apex and LWC",location:"India"},
  ];
  assert.deepEqual(rankJobs(jobs,profile,false,"").map(row=>row.job.id),["himalayas","lever","jooble"]);
  assert.deepEqual(rankJobs(jobs,profile,true,"").map(row=>row.job.id),["himalayas","lever"]);
});

test("one-click search plans share only the saved role and location with Jooble", () => {
  assert.deepEqual(recommendationSearch(parseProfile({}),true,true),{boards:false,jooble:null});
  assert.deepEqual(recommendationSearch(parseProfile({skills:["Apex"]}),true,true),{boards:false,jooble:null});
  assert.deepEqual(recommendationSearch(parseProfile({skills:["Apex","LWC"]}),true,true),{boards:true,jooble:null});
  assert.deepEqual(recommendationSearch(parseProfile({role:"Salesforce Developer",skills:["Apex","LWC"],location:"Ahmedabad"}),true,true),
    {boards:true,jooble:{keywords:"Salesforce Developer",location:"Ahmedabad",page:1}});
  assert.deepEqual(recommendationSearch(parseProfile({role:"Developer"}),false,false),{boards:false,jooble:null});
});
