import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";
const model = load("features/discover/model", { "../applications/posting-identity": load("features/applications/posting-identity") });
const lookup = load("server/job-lookup");
const { normalizeFeed, retrieveBoard } = load("server/job-discovery", {"../features/discover/model":model,"./job-lookup":lookup});
const { boardFromLink, boardEndpoint, parseCatalog, catalogStorage, filterJobs, captureJob, trackedJob } = model;
const gh = { provider:"Greenhouse", slug:"acme", name:"Acme" };
const lever = { provider:"Lever EU", slug:"acme", name:"Acme EU" };
const jobId = "12345678-1234-1234-1234-123456789abc";
const payload = { jobs: [{ id:123, title:"Salesforce Developer", location:{name:"Ahmedabad"}, updated_at:"2026-12-30T12:00:00Z",
  absolute_url:"http://127.0.0.1/admin", content:"<p>Apex and LWC</p>", salary:1000000 }, { id:123, title:"Duplicate" }, { id:"../admin", title:"Invalid"}] };
const json = value => Response.json(value);
test("only known HTTPS employer board URLs and strictly bounded catalogs", () => {
  assert.deepEqual(boardFromLink("https://boards.greenhouse.io/acme?tracking=1", "Acme"),gh);
  assert.deepEqual(boardFromLink("https://jobs.eu.lever.co/acme", "Acme EU"),lever);
  assert.equal(boardEndpoint(gh),"https://boards-api.greenhouse.io/v1/boards/acme/jobs");
  assert.equal(boardEndpoint(lever),"https://api.eu.lever.co/v0/postings/acme?mode=json&limit=100");
  for (const url of ["https://boards.greenhouse.io.evil.com/acme","https://user@boards.greenhouse.io/acme","http://boards.greenhouse.io/acme","https://boards.greenhouse.io:443/acme",
    "https://boards.greenhouse.io/acme/jobs/123","https://boards.greenhouse.io/../acme","https://boards.greenhouse.io/internal","https://127.0.0.1/acme",
    "https://boards.greenhouse.io/%2e%2e","https://boards.greenhouse.io/acme\\@evil.com"]) assert.equal(boardFromLink(url,"Acme"),null);
  assert.equal(parseCatalog([gh,gh]),null);
  assert.equal(parseCatalog([{...gh,slug:"../admin"}]),null);
  assert.equal(parseCatalog(Array.from({length:9},(_,i)=>({...gh,slug:"board"+i}))),null);
  assert.deepEqual(catalogStorage('{"boards":[],"bookmarks":["one","one",42]}'),{boards:[],bookmarks:["one"]});
  assert.deepEqual(catalogStorage("bad"),{boards:[],bookmarks:[]});
});
test("normalizes feeds, ignores arbitrary supplied links, salary, and duplicate IDs", () => {
  const result = normalizeFeed(gh,payload);
  assert.equal(result.jobs.length,1);
  const job=result.jobs[0];
  assert.equal(job.url,"https://job-boards.greenhouse.io/acme/jobs/123");
  assert.equal(job.id,"greenhouse:acme:123");
  assert.equal(job.mode,undefined);
  assert.equal(job.description,"Apex and LWC");
  assert.equal(job.dateKind,"Updated");
  assert.equal("salary" in job,false);
  const l = normalizeFeed(lever,[{id:jobId,text:"Engineer",categories:{location:"India"},workplaceType:"remote",descriptionPlain:"Apex",createdAt:Date.parse("2026-12-30T12:00:00Z"),
    hostedUrl:"https://evil.com/",salaryRange:{min:10}}]).jobs[0];
  assert.equal(l.url,"https://jobs.eu.lever.co/acme/"+jobId);
  assert.equal(l.mode,"Remote");
  assert.equal(l.dateKind,"Posted");
  assert.equal(captureJob(l).source,"Company website");
  for(const key of ["status","salaryMin","salaryMax","date"]) assert.equal(key in captureJob(l),false);
});
test("filters by keyword, location, mode, activity, bookmark and tracking", () => {
  const a=normalizeFeed(gh,payload).jobs[0];
  const b=normalizeFeed(lever,[{id:jobId,text:"Engineer",categories:{location:"India"},workplaceType:"remote"}]).jobs[0];
  const feeds=[{board:gh,jobs:[a,a]},{board:lever,jobs:[b]}];
  const defaults={query:"",location:"",mode:"",days:"",bookmarked:false,hideTracked:false};
  const records=[{id:"tracked",postingIdentity:a.id}];
  const filter = change => filterJobs(feeds,{...defaults,...change},[b.id],records,Date.parse("2027-01-01T00:00:00Z")).map(x=>x.id);
  assert.deepEqual(filter({}),[a.id,b.id]);
  assert.deepEqual(filter({query:"salesforce",location:"ahmedabad",mode:"Unknown",days:"7"}),[a.id]);
  assert.deepEqual(filter({mode:"Remote",bookmarked:true,hideTracked:true}),[b.id]);
  assert.deepEqual(filter({days:"7",hideTracked:true}),[]);
  assert.equal(trackedJob(a,[{id:"legacy",url:"https://boards.greenhouse.io/acme/jobs/123?ref=x"}]).id,"legacy");
});
test("bounded fetch only contacts fixed public endpoints, isolates failures and limits results", async () => {
  const feed=await retrieveBoard(gh,async (url,options)=>{
    assert.equal(url,boardEndpoint(gh,true)); assert.equal(options.redirect,"error"); assert.equal(options.credentials,"omit"); assert.ok(options.signal instanceof AbortSignal);
    return json(payload);
  });
  assert.equal(feed.jobs.length,1);
  assert.ok(feed.fetchedAt);
  const capped=normalizeFeed(gh,{jobs:Array.from({length:101},(_,i)=>({id:i+1,title:"Engineer"}))});
  assert.equal(capped.jobs.length,100); assert.equal(capped.limited,true);
  for(const response of [new Response(null,{status:404}),new Response(null,{status:429}),new Response(null,{status:302,headers:{location:"http://127.0.0.1/"}}),
    new Response("not json"),json({jobs:null}),new Response("{}",{headers:{"content-type":"application/json","content-length":"3000000"}}),
    json({jobs:[],extra:"x".repeat(2200000)})]) {
    const result=await retrieveBoard(gh,async()=>response);
    assert.ok(result.error); assert.deepEqual(result.jobs,[]);
  }
  let called=false;
  await assert.rejects(()=>retrieveBoard({...gh,slug:"../admin"},async()=>{called=true;return json(payload);}));
  assert.equal(called,false);
});

test("oversized rich Greenhouse feeds retry a lightweight listing once", async () => {
  const calls=[];
  const result=await retrieveBoard(gh,async url=>{
    calls.push(url);
    return calls.length===1 ? new Response("{}",{headers:{"content-type":"application/json","content-length":"3000000"}}) :
      json({jobs:[{id:123,title:"Engineer"}]});
  });
  assert.deepEqual(calls,[boardEndpoint(gh,true),boardEndpoint(gh,false)]);
  assert.equal(result.jobs[0].description,"");
  assert.equal(result.error,undefined);
});

test("legacy provider URLs use the same identity as apply and track", () => {
  const {jobs}=normalizeFeed(lever,[{id:jobId,text:"Engineer",categories:{location:"India"}}]);
  const prior={id:"previous",url:"https://jobs.eu.lever.co/acme/"+jobId.toUpperCase()+"?ref=old"};
  assert.equal(trackedJob(jobs[0],[prior]),prior);
  assert.equal(trackedJob(jobs[0],[{...prior,url:"https://jobs.lever.co/acme/"+jobId}]),undefined);
});

test("location and keyword terms tolerate punctuation and order without substring collisions", () => {
  const job = { ...normalizeFeed(gh,payload).jobs[0], role: "Junior Developer – Salesforce", location: "Ahmedabad, Gujarat" };
  const defaults = { query: "Salesforce Developer", location: "Ahmedabad India", mode: "", days: "", bookmarked: false, hideTracked: false };
  const filter = change => filterJobs([{board:gh,jobs:[job]}], {...defaults,...change}, [], [], Date.now());
  assert.equal(filter({}).length, 1);
  assert.equal(filter({location:"Ahmadabad, Gujarat, India"}).length, 1);
  assert.equal(filter({location:"Ahmedabad Germany"}).length, 0);
  assert.equal(filter({query:"Sales Developer"}).length, 0);
});

test("additional providers: Ashby is link-only, Himalayas targets a fixed India-filtered employer feed", async () => {
  const ashby = boardFromLink("https://jobs.ashbyhq.com/acme", "Acme");
  const remote = boardFromLink("https://himalayas.app/companies/acme/jobs", "Acme");
  assert.equal(ashby.provider, "Ashby");
  assert.equal(model.boardPage(ashby), "https://jobs.ashbyhq.com/acme");
  assert.equal(boardEndpoint(ashby), null);
  assert.equal(model.supportsAlerts(ashby), false);
  assert.equal((await retrieveBoard(ashby, async () => assert.fail("Ashby must not be fetched"))).jobs.length, 0);
  assert.equal(remote.provider, "Himalayas");
  assert.equal(boardEndpoint(remote), "https://himalayas.app/jobs/api/search?company=acme&country=IN&page=1");
  assert.equal(model.supportsAlerts(remote), false);
  for (const url of ["https://jobs.ashbyhq.com/acme/123", "https://himalayas.app.evil.com/companies/acme",
    "https://himalayas.app/companies/acme/jobs/engineer", "https://himalayas.app/companies/../acme", "http://himalayas.app/companies/acme"])
    assert.equal(boardFromLink(url, "Acme"), null);
  const guid = "https://himalayas.app/companies/acme/jobs/engineer";
  const row = { guid, applicationLink: guid + "?ref=original", companySlug:"acme", companyName:"Actual employer",
    title:"Engineer", excerpt:"Apex", expiryDate: Math.floor(Date.now()/1000)+3600, pubDate:1700000000, locationRestrictions:["India"] };
  const payload = { totalCount: 35, jobs: [row, row, {...row, expiryDate: 1}, {...row, applicationLink:"https://evil.com/"},
    {...row, companySlug:"other"}, {...row, guid:"https://himalayas.app/companies/acme/jobs/other"}] };
  let calls = 0;
  const feed = await retrieveBoard(remote, async (url, options) => {
    calls++; assert.equal(url, boardEndpoint(remote)); assert.equal(options.redirect, "error"); return json(payload);
  });
  assert.equal(feed.jobs.length, 1);
  assert.equal(feed.limited, true);
  const job = feed.jobs[0];
  assert.equal(job.url, row.applicationLink); assert.equal(job.company, "Actual employer"); assert.equal(job.mode, "Remote");
  assert.equal(captureJob(job).source, "Other");
  assert.equal(trackedJob(job, [{id:"saved",url:guid}]).id, "saved");
  const filters = {query:"",location:"India",mode:"Remote",days:"",bookmarked:false,hideTracked:true};
  assert.equal(filterJobs([feed],filters,[],[{url:guid}],Date.now()).length,0);
  const cached = await retrieveBoard({...remote,name:"Different account label"}, async () => assert.fail("use cached public data"));
  assert.equal(cached.board.name,"Different account label"); assert.equal(calls,1);
});

test("unified search combines indexed and employer results, deduplicates IDs and flags cross-source similarities", () => {
  const filters = { query:"Salesforce", location:"Ahmedabad", mode:"", days:"", bookmarked:false, hideTracked:false };
  const original = {id:"greenhouse:acme:1",board:"Greenhouse:acme",company:"Acme",role:"Salesforce Developer",location:"Ahmedabad",url:"https://job-boards.greenhouse.io/acme/jobs/1",description:""};
  const indexed = {...original,id:"jooble:99",board:"Jooble:India",origin:"Jooble",url:"https://in.jooble.org/jdp/99"};
  const jobs = model.filterJobs([{jobs:[original,original]}], filters, [], [], Date.now(), [indexed,indexed]);
  assert.equal(jobs.length,2);
  assert.deepEqual([...model.possibleDuplicateIds(jobs)].sort(),[original.id,indexed.id].sort());
  assert.equal(model.filterJobs([], {...filters,hideTracked:true}, [], [{url:indexed.url}], Date.now(), [indexed]).length,0);
  assert.equal(model.filterJobs([], {...filters,query:"other",location:"India"}, [], [], Date.now(), [indexed]).length,1);
});

test("platform shortcuts reuse only explicitly entered terms on fixed HTTPS destinations", () => {
  const { platformSearches } = load("features/discover/platform-search");
  const queries = platformSearches("  Salesforce   Developer ", " Ahmedabad, India ");
  assert.deepEqual(queries.map(item => item.name), ["LinkedIn", "Google Jobs", "Indeed", "Naukri"]);
  const [linkedIn, google, indeed, naukri] = queries.map(item => new URL(item.url));
  assert.equal(linkedIn.origin, "https://www.linkedin.com");
  assert.equal(linkedIn.pathname, "/jobs/search/");
  assert.equal(linkedIn.searchParams.get("keywords"), "Salesforce Developer");
  assert.equal(linkedIn.searchParams.get("location"), "Ahmedabad, India");
  assert.equal(google.origin, "https://www.google.com");
  assert.equal(google.searchParams.get("q"), "Salesforce Developer jobs in Ahmedabad, India");
  assert.equal(google.searchParams.get("ibp"), "htl;jobs");
  assert.equal(indeed.origin, "https://in.indeed.com");
  assert.equal(indeed.searchParams.get("q"), "Salesforce Developer");
  assert.equal(indeed.searchParams.get("l"), "Ahmedabad, India");
  assert.equal(naukri.origin, "https://www.naukri.com");
  assert.equal(naukri.pathname, "/salesforce-developer-jobs-in-ahmedabad");
  assert.equal(naukri.searchParams.get("k"), "Salesforce Developer");
  assert.equal(naukri.searchParams.get("l"), "Ahmedabad, India");
  assert.equal(new URL(platformSearches("Apex", "")[2].url).searchParams.get("l"), "India");
  assert.equal(new URL(platformSearches("Apex", "")[3].url).pathname, "/apex-jobs");
  for (const query of ["", "  ", "x".repeat(121), "Apex\nLWC"]) assert.deepEqual(platformSearches(query, "India"), []);
  assert.deepEqual(platformSearches("Apex", "x".repeat(121)), []);
  const role = "C++ & R/D #東京 https://evil.test";
  const special = platformSearches(role, "અમદાવાદ, India");
  assert.deepEqual(special.map(item => new URL(item.url).origin), queries.map(item => new URL(item.url).origin));
  assert.equal(new URL(special[0].url).searchParams.get("keywords"), role);
  assert.equal(new URL(special[3].url).searchParams.get("k"), role);
  assert.equal(new URL(special[3].url).hash, "");
});
