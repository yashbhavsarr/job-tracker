import { createHandoff } from "./handoff.js";

const handoff = createHandoff(chrome);
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  handoff.handle(message, sender).then(respond, () => respond({ ok: false }));
  return true;
});
chrome.tabs.onRemoved.addListener(tabId => { handoff.forget(tabId).catch(() => {}); });
