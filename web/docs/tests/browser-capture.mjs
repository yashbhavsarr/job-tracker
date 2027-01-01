import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";
const quick = load("features/applications/quick-capture");
const { browserCapture } = load("features/applications/browser-capture", {"./quick-capture":quick});
const nonce = "abcdefgh";
const envelope = {type:"JOBTRACK_BROWSER_CAPTURE_RESPONSE", nonce, captureId:"12345678-1234-1234-1234-123456789abc",
  payload:{url:"https://www.linkedin.com/jobs/view/123",company:"Acme",role:"Engineer",location:"Ahmedabad",mode:"",description:"Apex\nLWC",status:"Applied",salaryMin:600000}};
test("explicitly allowlists only editable draft fields and infers source", () => {
  const result = browserCapture(envelope,nonce);
  assert.deepEqual(result.fields,{url:envelope.payload.url,source:"LinkedIn",company:"Acme",role:"Engineer",location:"Ahmedabad",description:"Apex\nLWC"});
});
test("rejects wrong nonce, malformed, oversized or unsafe content", () => {
  for(const input of [null, {}, {...envelope,nonce:"wrong"}, {...envelope,captureId:"x"},
    ...[{url:"javascript:alert(1)"},{url:"https://user@linkedin.com/jobs/view/123"},{url:"https://evil.com"},{role:"x".repeat(121)},{company:"One\nTwo"},{description:"a\u0000b"},{mode:"Uncertain"}].map(change=>({...envelope,payload:{...envelope.payload,...change}}))])
    assert.equal(browserCapture(input,nonce),null);
});
