import assert from "node:assert/strict";
import { test } from "node:test";
import { APP_URL, CAPTURE_TTL } from "../capture.js";
import { createHandoff } from "../handoff.js";

const payload = { url: "https://linkedin.com/jobs/view/123", company:"Acme", role:"Developer" };
const id = "12345678-1234-1234-1234-123456789abc";
const popup = { id:"extension", url:"chrome-extension://extension/popup.html" };
const sender = (tabId = 1, url = APP_URL, frameId = 0) => ({ id:"extension", tab:{ id:tabId }, url, frameId });
function fixture(fails = false) {
  let clock = 100, next = 1;
  const data = {}, tabs = new Map();
  const api = {
    runtime:{id:"extension",getURL: path => "chrome-extension://extension/" + path},
    storage:{session:{
      get: async name => name === null ? {...data} : {[name]:data[name]},
      set: async value => Object.assign(data,value),
      remove: async keys => { for (const name of [keys].flat()) delete data[name]; }
    }},
    tabs:{
      create: async options => { const id = next++; tabs.set(id, options); return { id }; },
      update: async (id, options) => { if (fails) throw Error("navigation"); tabs.set(id,options); },
      remove: async id => tabs.delete(id)
    }
  };
  return { flow:createHandoff(api, () => clock, () => id), data, tabs, advance: amount => {clock += amount;} };
}
const open = flow => flow.handle({type:"open-capture",payload},popup);
const peek = (flow, source = sender()) => flow.handle({type:"peek-capture"},source);

test("capture is scoped to a fresh tab, origin and top frame; explicit ack consumes it", async () => {
  const {flow,tabs,data} = fixture();
  assert.deepEqual(await open(flow), {ok:true});
  assert.deepEqual(tabs.get(1), {url:APP_URL,active:true});
  assert.equal(await peek(flow,sender(2)).then(r=>r.ok), false);
  assert.equal(await peek(flow,sender(1,"https://evil.com/dashboard/applications")).then(r=>r.ok), false);
  assert.equal(await peek(flow,sender(1,APP_URL,1)).then(r=>r.ok), false);
  const result = await peek(flow);
  assert.equal(result.payload.role,"Developer");
  assert.equal(result.captureId,id);
  assert.equal(await peek(flow).then(r=>r.ok), true);
  assert.equal(await flow.handle({type:"ack-capture",captureId:"wrong"},sender()).then(r=>r.ok), false);
  assert.equal(await flow.handle({type:"ack-capture",captureId:id},sender()).then(r=>r.ok), true);
  assert.equal(await peek(flow).then(r=>r.ok), false);
  assert.deepEqual(data,{});
});
test("expiry, tab closure, unauthorized callers, and failed navigation", async () => {
  const {flow,data,advance} = fixture();
  assert.equal(await flow.handle({type:"open-capture",payload},sender()).then(r=>r.ok), false);
  assert.equal(await flow.handle({type:"open-capture",payload:{url:"javascript:alert(1)"}},popup).then(r=>r.ok), false);
  await open(flow);
  advance(CAPTURE_TTL);
  assert.equal(await peek(flow).then(r=>r.ok), false);
  assert.deepEqual(data,{});
  await open(flow);
  await flow.forget(2);
  assert.deepEqual(data,{});
  const failed = fixture(true);
  assert.equal(await open(failed.flow).then(r=>r.ok), false);
  assert.equal(failed.tabs.size,0);
  assert.deepEqual(failed.data,{});
});
