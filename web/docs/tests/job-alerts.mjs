import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const identity = load("features/applications/posting-identity");
const model = load("features/discover/model", { "../applications/posting-identity": identity });
const recommendations = load("features/discover/recommendations", { "./model": model });
const { alertPosting, parseAlerts, emptyAlerts, defaultAlertPreferences, alertMatch, mergeAlertScan, changeAlerts, unreadAlerts, alertLimit, seenLimit, snoozeDay } =
  load("features/discover/alerts", { "../applications/posting-identity": identity, "./model": model, "./recommendations": recommendations, "./jooble-model": load("features/discover/jooble-model") });
const gh = { provider: "Greenhouse", slug: "acme", name: "Acme" };
const second = { provider: "Greenhouse", slug: "other", name: "Other" };
const now = Date.parse("2027-01-01T10:00:00Z");
const profile = recommendations.parseProfile({ skills: ["Apex", "LWC"], role: "Salesforce Developer", location: "Ahmedabad", mode: "Remote", experience: "Entry" });
const enabled = { ...emptyAlerts, preferences: { ...defaultAlertPreferences, enabled: true } };
function job(id = 1, board = gh, extra = {}) {
  return { id: "greenhouse:" + board.slug + ":" + id, board: model.boardKey(board), role: "Junior Salesforce Developer",
    company: board.name, mode: "Remote", description: "Apex LWC", location: "Ahmedabad",
    url: "https://job-boards.greenhouse.io/" + board.slug + "/jobs/" + id, ...extra };
}
const feed = (jobs, board = gh, extra = {}) => ({ board, jobs, fetchedAt: new Date(now).toISOString(), ...extra });
const scan = (state, feeds, records = [], time = now, boards = [gh]) => mergeAlertScan(state, feeds, boards, profile, records, time);

test("alert preferences require recognized skill coverage or explicit unscored role match", () => {
  assert.equal(alertMatch(job(), profile, enabled.preferences).score, 67); // Salesforce also appears in the title.
  assert.equal(alertMatch(job(), profile, { ...enabled.preferences, minCoverage: 75 }), null);
  assert.equal(alertMatch(job(1, gh, { description: "" }), profile, enabled.preferences).score, null);
  assert.equal(alertMatch(job(1, gh, { description: "" }), profile, { ...enabled.preferences, roleOnly: false }), null);
  assert.equal(alertMatch(job(1, gh, { role: "Chef", description: "", location: "Ahmedabad" }), profile, enabled.preferences), null);
  assert.ok(alertMatch(job(1, gh, { mode: undefined }), profile, enabled.preferences));
  assert.equal(alertMatch(job(1, gh, { mode: undefined }), profile, { ...enabled.preferences, requirePreferences: true }), null);
  assert.ok(alertMatch(job(), profile, { ...enabled.preferences, requirePreferences: true }));
  assert.equal(alertMatch(job(), recommendations.emptyProfile, enabled.preferences), null);
});

test("only opted-in, successful selected feeds generate alerts; known tracked and repeated IDs are skipped", () => {
  const first = job(), tracked = job(2);
  assert.equal(scan(emptyAlerts, [feed([first])]), emptyAlerts);
  const prior = { id: "app", url: tracked.url, postingIdentity: null };
  const state = scan(enabled, [feed([first, first, tracked]), feed([job(3, second)], second)], [prior]);
  assert.equal(state.alerts.length, 1); assert.equal(state.alerts[0].id, first.id);
  assert.equal(state.scan.added, 1); assert.equal(state.scan.checked, 1);
  assert.equal(unreadAlerts(state, now), 1);
  const again = scan(parseAlerts(JSON.stringify(state)), [feed([first, job(4)])], [], now + 1000);
  assert.equal(again.alerts.length, 2); assert.equal(again.scan.added, 1);
  assert.equal(again.alerts.find(a => a.id === first.id).lastSeen, now + 1000);
  const trackedAfterward = scan(again, [feed([first, job(4)])], [{ id: "existing", postingIdentity: first.id }], now + 2000);
  assert.equal(trackedAfterward.alerts.length, 1);
  assert.ok(trackedAfterward.seen.includes(first.id));
});

test("partial, limited and failed refreshes preserve alert state and freshness without false closure", () => {
  const first = scan(enabled, [feed([job()])]);
  const partial = scan(first, [feed([job(2,second)],second,{limited:true}), feed([],gh,{error:"Rate limit"})], [], now + 1000, [gh,second]);
  assert.deepEqual(partial.scan, { at: now + 1000, checked: 1, failed: 1, limited: 1, added: 1, dropped: 0 });
  assert.equal(partial.alerts.find(a => a.id === job().id).lastSeen, now);
  const failure = mergeAlertScan(partial, [], [gh,second], profile, [], now + 2000, true);
  assert.equal(failure.scan.failed, 2); assert.equal(failure.scan.checked, 0); assert.equal(failure.scan.added, 0);
  assert.equal(failure.lastSuccess, now + 1000); assert.deepEqual(failure.alerts, partial.alerts);
  const empty = scan(failure, [feed([])], [], now + 3000);
  assert.equal(empty.alerts.length, 2);
});

test("snooze expiry, read-all, dismissal, reload and explicit reset retain correct deduplication", () => {
  const one = job(), two = job(2);
  let state = scan(enabled, [feed([one,two])]);
  state = changeAlerts(state, { type: "snooze", id: one.id }, now);
  assert.equal(unreadAlerts(state, now), 1);
  state = changeAlerts(state, { type: "read-all" }, now);
  assert.equal(unreadAlerts(state, now), 0);
  state = parseAlerts(JSON.stringify(state));
  assert.equal(unreadAlerts(state, now + snoozeDay), 1);
  state = changeAlerts(state, { type: "dismiss", id: one.id }, now + snoozeDay);
  state = scan(state, [feed([one,two])], [], now + snoozeDay + 1);
  assert.equal(state.alerts.length, 1); assert.equal(state.scan.added, 0);
  state = changeAlerts(state, { type: "clear" }, now);
  assert.equal(state.preferences.enabled, true); assert.equal(state.alerts.length, 0); assert.equal(state.seen.length, 0);
  assert.equal(scan(state, [feed([one])]).scan.added, 1);
});

test("inbox caps preserve pending alerts; suppressed matches become eligible after room is freed", () => {
  const jobs = Array.from({ length: 100 }, (_, i) => job(i + 1));
  let state = scan(enabled, [feed(jobs)]);
  assert.equal(state.alerts.length, alertLimit);
  const extra = job(200, second);
  state = scan(state, [feed([extra],second)], [], now + 1, [second]);
  assert.equal(state.scan.dropped, 1); assert.equal(state.scan.added, 0);
  assert.equal(state.alerts.length, alertLimit); assert.ok(!state.seen.includes(extra.id));
  state = changeAlerts(state, { type: "read-all" }, now + 1);
  state = scan(state, [feed([extra],second)], [], now + 2, [second]);
  assert.equal(state.scan.added, 1); assert.ok(state.alerts.some(a => a.id === extra.id)); assert.equal(state.alerts.length, alertLimit);
  const huge = { ...state, seen: Array.from({ length: 3000 }, (_,i) => job(i + 1000).id) };
  assert.equal(parseAlerts(JSON.stringify(huge)).seen.length, seenLimit);
});

test("persisted snapshots are bounded and canonical links cannot be replaced with arbitrary URLs", () => {
  assert.deepEqual(alertPosting("lever:jobs.eu.lever.co:acme:12345678-1234-1234-1234-123456789abc"), {
    url: "https://jobs.eu.lever.co/acme/12345678-1234-1234-1234-123456789abc", board: "Lever EU:acme",
  });
  for (const id of ["javascript:alert(1)", "greenhouse:../evil:1", "greenhouse:internal:1", "lever:evil.com:acme:12345678-1234-1234-1234-123456789abc"]) assert.equal(alertPosting(id), null);
  const state = scan(enabled,[feed([job()])]);
  const input = { ...state, preferences: { enabled: true, minCoverage: 999 }, alerts: [
    {...state.alerts[0], url: "javascript:alert(1)", description: "private text", score: 999},
    {...state.alerts[0], id: "greenhouse:evil:1"}, {...state.alerts[0], id: "bad"}
  ], seen: ["bad", job().id, job().id] };
  const parsed = parseAlerts(JSON.stringify(input));
  assert.equal(parsed.alerts.length,1); assert.equal(parsed.alerts[0].score,null);
  assert.equal("url" in parsed.alerts[0],false); assert.equal("description" in parsed.alerts[0],false);
  assert.equal(parsed.preferences.minCoverage,50); assert.deepEqual(parsed.seen,[job().id]);
  assert.equal(alertPosting(parsed.alerts[0].id).url,job().url);
  assert.deepEqual(parseAlerts("not json"),emptyAlerts);
});

test("old alerts require fresh evidence and irrelevant single-skill jobs never trigger", () => {
  const one = job();
  const finance = job(2, gh, {role:"Accounts Receivable Coordinator", location:"Germany", description:"Apex"});
  assert.equal(alertMatch(finance, profile, enabled.preferences), null);
  let state = scan(enabled, [feed([one, finance])]);
  assert.equal(state.alerts.length, 1);
  const legacy = { ...state.alerts[0] }; delete legacy.review;
  state = parseAlerts(JSON.stringify({...state, alerts:[legacy]}));
  assert.equal(state.alerts[0].review, true);
  assert.equal(unreadAlerts(state, now), 0);
  state = scan(state, [feed([one])], [], now+1);
  assert.equal(state.alerts[0].review, false);
  assert.equal(state.scan.added, 0);
  state = mergeAlertScan(state, [feed([one])], [gh], {...profile, role:"Accountant"}, [], now+2);
  assert.equal(state.alerts[0].review, true);
  assert.equal(unreadAlerts(state, now+2), 0);
  state = scan(state, [feed([one])], [], now+3);
  assert.equal(state.alerts[0].review, false);
  assert.equal(state.scan.added, 0);
});

test("explicit higher experience rejects alerts despite a junior title and skill coverage", () => {
  const posting=job(1,gh,{description:"Apex LWC. Minimum 4 years of Salesforce development experience."});
  assert.equal(alertMatch(posting,profile,enabled.preferences),null);
  assert.equal(scan(enabled,[feed([posting])]).alerts.length,0);
});

test("Himalayas and Jooble alerts validate canonical links, skip tracked or expired jobs and persist", () => {
  const board = {provider:"Himalayas",slug:"acme",name:"Acme"};
  const remote = { ...job(), id:"himalayas:acme:junior-developer", board:model.boardKey(board), origin:"Himalayas",
    url:"https://himalayas.app/companies/acme/jobs/junior-developer/apply", expiresAt:now+60000 };
  const indexed = {...job(),id:"jooble:-123",board:"Jooble:India",origin:"Jooble",url:"https://in.jooble.org/jdp/-123?ref=test"};
  const forged = {...indexed,id:"jooble:456",url:"https://evil.example/jdp/456"};
  const result = mergeAlertScan(enabled,[feed([remote,{...remote,id:"himalayas:acme:expired",url:"https://himalayas.app/companies/acme/jobs/expired",expiresAt:now}],board,{limited:true})],[board],profile,[],now,false,{jobs:[indexed,forged],failed:false,limited:true});
  assert.equal(result.alerts.length,2);
  assert.deepEqual(result.scan,{at:now,checked:2,failed:0,limited:2,added:2,dropped:0});
  assert.equal(alertPosting(indexed.id).url,"https://in.jooble.org/jdp/-123");
  assert.equal(alertPosting(remote.id).url,"https://himalayas.app/companies/acme/jobs/junior-developer");
  assert.equal(alertPosting("himalayas:acme:../bad"),null);
  assert.equal(parseAlerts(JSON.stringify(result)).alerts.length,2);
  assert.equal(unreadAlerts(result,now+60001),1);
  const tracked = mergeAlertScan(result,[],[],profile,[{url:indexed.url}],now+60001,false,{jobs:[],failed:true,limited:false});
  assert.equal(tracked.alerts.length,1); assert.equal(tracked.alerts[0].review,true);
  assert.equal(tracked.lastSuccess,now); assert.equal(tracked.scan.failed,1);
  const onlyIndex=mergeAlertScan(enabled,[],[],profile,[],now,false,{jobs:[indexed],failed:false,limited:false});
  assert.equal(onlyIndex.alerts.length,1);
  assert.equal(mergeAlertScan(emptyAlerts,[],[],profile,[],now,false,{jobs:[indexed],failed:false,limited:false}),emptyAlerts);
});

test("strong-only preference and bounded digest across eight boards and Jooble", () => {
  const strong={...job(),description:"Apex LWC",role:"Junior Salesforce Developer"};
  const potential={...strong,mode:undefined};
  assert.equal(alertMatch(strong,profile,{...enabled.preferences,strongOnly:true}).tier,"strong");
  assert.equal(alertMatch(potential,profile,{...enabled.preferences,strongOnly:true}),null);
  const parsed=parseAlerts(JSON.stringify({...enabled,preferences:{...enabled.preferences,strongOnly:true},scan:{at:now,checked:9,failed:0,limited:8,added:100,dropped:700}}));
  assert.equal(parsed.preferences.strongOnly,true);
  assert.deepEqual(parsed.scan,{at:now,checked:9,failed:0,limited:8,added:100,dropped:700});
});
