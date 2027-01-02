import { parseJobCapture } from "./quick-capture.js";
import { normalizePostingLink, normalizeCapture, readPublicMetadata, chooseMetadata } from "./capture.js";

const form = document.getElementById("capture");
const status = document.getElementById("status");
const button = document.getElementById("send");
const keys = ["url", "company", "role", "location", "mode", "description"];
const fields = Object.fromEntries(keys.map(key => [key, document.getElementById(key)]));

const fill = document.getElementById("fill");
fill.addEventListener("click", () => {
  const draft = parseJobCapture(fields.description.value);
  let count = 0;
  for (const key of ["role", "company", "location", "mode"]) {
    if (!fields[key].value.trim() && draft[key]) {
      fields[key].value = draft[key];
      count++;
    }
  }
  status.textContent = count ? "Check the suggested details below." : "No new details found. Enter missing fields below.";
});

async function prepare() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const posting = normalizePostingLink(tab?.url);
  if (!posting || !Number.isInteger(tab?.id)) {
    status.textContent = "Open an individual supported job posting, then click JobTrack again. Otherwise use Quick import manually.";
    return;
  }
  let data = normalizeCapture({ url: posting.url });
  if (posting.metadata) {
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tab.id }, func: readPublicMetadata, args: [tab.url],
      });
      data = chooseMetadata(posting, result?.result) ?? data;
    } catch { /* A link-only draft remains available. */ }
  }
  if (!data) return;
  for (const key of keys) fields[key].value = data[key];
  status.textContent = data.role ? posting.provider + " details captured. Review or correct them below."
    : posting.provider + " link captured. Paste the job header below.";
  form.hidden = false;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const payload = normalizeCapture(Object.fromEntries(keys.map(key => [key, fields[key].value])));
  if (!payload) { status.textContent = "This posting link is not supported."; return; }
  button.disabled = true;
  status.textContent = "Opening JobTrack…";
  try {
    const result = await chrome.runtime.sendMessage({ type: "open-capture", payload });
    if (!result?.ok) throw new Error("Not opened");
    window.close();
  } catch {
    status.textContent = "Could not open JobTrack. Try again or open Quick import manually.";
    button.disabled = false;
  }
});

prepare().catch(() => { status.textContent = "Could not read the active tab. Use Quick import manually."; });
