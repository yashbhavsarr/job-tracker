import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const types = load("types/application");
const fields = load("features/applications/fields");
const identity = load("features/applications/posting-identity");
const model = load("features/applications/apply-tracking", { zod: { z }, "@/types/application": types, "./posting-identity": identity });
const id = "00000000-0000-4000-8000-000000000001";
const owner = "00000000-0000-4000-8000-000000000002";
const another = "00000000-0000-4000-8000-000000000003";
const requestId = "00000000-0000-4000-8000-000000000004";
const url = "https://job-boards.greenhouse.io/acme/jobs/123";
const stamp = "2026-12-01T00:00:00+00:00";
const newer = "2026-12-02T00:00:00+00:00";
const input = { company:"Acme", role:"Engineer", location:"India", mode:"Remote", url, description:"Apex", requestId, reviewedIds:[] };
const summary = { id, company:"Acme", role:"Engineer", location:"India", mode:"Remote", status:"Saved", date:"2026-12-01", url, updatedAt:stamp, submittedOn:null };

test("canonical provider URLs reject untrusted destinations, credentials and non-individual pages", () => {
  assert.deepEqual(model.canonicalPosting("https://boards.greenhouse.io/acme/jobs/123?x=2#x"),{key:"greenhouse:acme:123",url});
  assert.equal(model.canonicalPosting("https://jobs.eu.lever.co/acme/00000000-0000-4000-8000-000000000001").key,"lever:jobs.eu.lever.co:acme:00000000-0000-4000-8000-000000000001");
  for (const invalid of ["http://boards.greenhouse.io/acme/jobs/123","https://boards.greenhouse.io:443/acme/jobs/123","https://boards.greenhouse.io@evil.invalid/acme/jobs/123","https://boards.greenhouse.io/acme","https://www.linkedin.com/jobs/view/123","javascript:alert(1)","https://boards.greenhouse.io/acme/jobs/123\\x"]) assert.equal(model.canonicalPosting(invalid),null,invalid);
  assert.equal(model.safeApplicationUrl("https://user:secret@evil.invalid"),"");
  assert.equal(model.safeApplicationUrl("javascript:alert(1)"),"");
  assert.equal(model.safeApplicationUrl("https://example.invalid/jobs/1"),"https://example.invalid/jobs/1");
});
test("exact records are reused, ambiguous legacy records block creation, fuzzy matches need explicit review", () => {
  assert.equal(model.trackingPlan(input,[],[]).kind,"create");
  assert.equal(model.trackingPlan(input,[{...summary,url:"http://boards.greenhouse.io/acme/jobs/123?x=1",postingIdentity:null}],[]).kind,"reuse");
  assert.equal(model.trackingPlan(input,[summary,{...summary,id:another}],[]).kind,"ambiguous");
  const fuzzy={...summary,url:"https://job-boards.greenhouse.io/acme/jobs/456"};
  assert.equal(model.trackingPlan(input,[fuzzy],[]).kind,"review");
  assert.equal(model.trackingPlan(input,[fuzzy],[id]).kind,"create");
  assert.equal(model.trackingPlan(input,[fuzzy,{...fuzzy,id:another}],[id]).kind,"review");
  assert.equal(model.trackingPlan(input,[summary],[id]).kind,"reuse");
});
test("submission requires a valid explicit confirmation, preserves prior date and never downgrades", () => {
  const record={id,status:"Saved",updatedAt:stamp,submittedOn:null,url};
  const confirmation={id,version:stamp,date:"2026-12-02",confirmed:true};
  assert.equal(model.confirmSubmissionInput.safeParse({...confirmation,confirmed:false}).success,false);
  assert.equal(model.confirmSubmissionInput.safeParse({...confirmation,date:"2026-02-30"}).success,false);
  assert.equal(model.confirmSubmissionInput.safeParse({...confirmation,user_id:another}).success,false);
  assert.equal(model.submissionPlan(record,confirmation,"2026-12-01").kind,"invalid-date");
  assert.deepEqual(model.submissionPlan(record,confirmation,"2026-12-02"),{kind:"apply",date:"2026-12-02"});
  assert.deepEqual(model.submissionPlan({...record,submittedOn:"2026-11-30"},confirmation,"2026-12-02"),{kind:"apply",date:"2026-11-30"});
  assert.equal(model.submissionPlan({...record,updatedAt:newer},confirmation,"2026-12-02").kind,"stale");
  for(const status of types.statuses.filter(value=>value!=="Saved")) assert.equal(model.submissionPlan({...record,status},confirmation,"2026-12-02").kind,"unchanged");
});

function harness() {
  let current = null, user = {id:owner}, recovery = false, rows = [], collision = false, staleWrite = false;
  const rpcs=[], updates=[], reads=[];
  const row = () => ({id,status:"saved",updated_at:stamp,applied_on:null,posting_url:url});
  const client = {
    rpc(name,args) {
      rpcs.push({name,args});
      current=row();rows=[summary];
      return collision ? {error:{code:"23505"},data:null} : {error:null,data:id};
    },
    from(table) {
      assert.equal(table,"applications");
      return {
        select() { return {match(scope) { reads.push(scope); return {maybeSingle:async()=>({error:null,data:scope.user_id===owner && scope.id===id ? current : null})}; }}; },
        update(patch) { return {match(scope) { updates.push({scope,patch});return {select() {return {maybeSingle:async()=>{
          if(staleWrite || !current || scope.user_id!==owner || scope.id!==id || scope.status!==current.status || scope.updated_at!==current.updated_at) return {error:null,data:null};
          current={...current,...patch,updated_at:newer};return {error:null,data:{id}};
        }}}}; }}; },
      };
    },
  };
  const actions=load("server/apply-tracking-actions",{
    "next/cache":{revalidatePath(){}}, "./auth":{getAccountContext:async()=>user?{client,user}:null},
    "./recovery":{hasRecovery:async()=>recovery},
    "./applications":{dbMode:{Remote:"remote",Hybrid:"hybrid","On-site":"on_site"},statusLabel:value=>value[0].toUpperCase()+value.slice(1),readApplications:async()=>({records:rows})},
    "@/features/applications/fields":{...fields,dateKey:()=>"2026-12-02"}, "@/features/applications/apply-tracking":model,
  });
  return {actions, rpcs, updates, reads, setUser:value=>{user=value},setRecovery:value=>{recovery=value},
    setRows:value=>{rows=value},setCurrent:value=>{current=value},setCollision:value=>{collision=value},setStaleWrite:value=>{staleWrite=value},row};
}
test("prepare uses owner session, preserves idempotent request ID, creates Saved only and reuses concurrent winner", async () => {
  const h=harness(), {prepareTrackedApplication:prepare}=h.actions;
  h.setUser(null);assert.ok((await prepare(input)).error);h.setUser({id:owner});
  h.setRecovery(true);assert.ok((await prepare(input)).error);h.setRecovery(false);
  assert.ok((await prepare({...input,user_id:another})).error);
  assert.ok((await prepare({...input,mode:undefined})).error);
  assert.equal(h.rpcs.length,0);
  const created=await prepare(input);
  assert.equal(created.record.id,id);assert.equal(created.record.status,"Saved");
  assert.equal(h.rpcs[0].args.p_status,"saved");
  assert.equal(h.rpcs[0].args.p_request_id,requestId);
  assert.equal(h.rpcs[0].args.p_work_mode,"remote");
  assert.equal(h.rpcs[0].args.p_source,"Company website");
  assert.equal("p_salary_min" in h.rpcs[0].args,false);
  assert.equal("user_id" in h.rpcs[0].args,false);
  assert.deepEqual(h.reads[0],{user_id:owner,id});
  assert.equal((await prepare({...input,mode:undefined})).record.id,id);assert.equal(h.rpcs.length,1);
  const collision=harness();collision.setCollision(true);
  assert.equal((await collision.actions.prepareTrackedApplication(input)).record.id,id);
  assert.equal(collision.rpcs.length,1);
});
test("server returns review before creation and blocks ambiguous exact postings", async () => {
  const h=harness(), prepare=h.actions.prepareTrackedApplication;
  h.setRows([{...summary,url:"https://job-boards.greenhouse.io/acme/jobs/456"}]);
  const review=await prepare(input);assert.equal(review.review[0].id,id);assert.equal(h.rpcs.length,0);
  h.setRows([summary,{...summary,id:another}]);
  assert.equal((await prepare(input)).blocked,true);assert.equal(h.rpcs.length,0);
});
test("confirm scopes every read and CAS to owner and Saved state, handles retry and stale version without overwriting fields", async () => {
  const h=harness(), confirm=h.actions.confirmApplicationSubmission;
  const change={id,version:stamp,date:"2026-12-02",confirmed:true};
  h.setCurrent(h.row());h.setUser({id:another});
  assert.ok((await confirm(change)).error);assert.equal(h.updates.length,0);
  h.setUser({id:owner});h.setRecovery(true);assert.ok((await confirm(change)).error);h.setRecovery(false);
  assert.ok((await confirm({...change,confirmed:false})).error);
  assert.ok((await confirm({...change,date:"2026-12-03"})).error);
  assert.ok((await confirm({...change,version:newer})).error);
  assert.equal(h.updates.length,0);
  h.setStaleWrite(true);assert.ok((await confirm(change)).error);h.setStaleWrite(false);
  const result=await confirm(change);
  assert.equal(result.record.status,"Applied");assert.equal(result.record.submittedOn,change.date);
  assert.deepEqual(h.updates.at(-1),{scope:{user_id:owner,id,status:"saved",updated_at:stamp},patch:{status:"applied",applied_on:"2026-12-02"}});
  const count=h.updates.length;
  assert.equal((await confirm(change)).record.status,"Applied");assert.equal(h.updates.length,count);
  h.setCurrent({...h.row(),status:"interview",applied_on:"2026-12-01"});
  assert.equal((await confirm(change)).record.status,"Interview");assert.equal(h.updates.length,count);
});
