import { APP_URL, CAPTURE_TTL, isCapturePage, normalizeCapture } from "./capture.js";

const prefix = "jobtrack-capture:";
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const key = id => prefix + id;

export function createHandoff(api, now = Date.now, newId = () => crypto.randomUUID()) {
  const storage = api.storage.session;
  let queue = Promise.resolve();

  async function handle(message, sender) {
    if (sender.id !== api.runtime.id || !message || typeof message !== "object") return { ok: false };
    if (message.type === "open-capture") {
      if (sender.url !== api.runtime.getURL("popup.html")) return { ok: false };
      const payload = normalizeCapture(message.payload);
      if (!payload) return { ok: false };
      const entries = Object.entries(await storage.get(null)).filter(([name]) => name.startsWith(prefix));
      const expired = entries.filter(([, item]) => !item || item.expiresAt <= now()).map(([name]) => name);
      if (expired.length) await storage.remove(expired);
      if (entries.length - expired.length >= 20) return { ok: false };
      let tabId;
      try {
        const tab = await api.tabs.create({ url: "about:blank", active: false });
        if (!Number.isInteger(tab.id)) throw new Error("No tab");
        tabId = tab.id;
        await storage.set({ [key(tabId)]: { captureId: newId(), expiresAt: now() + CAPTURE_TTL, payload } });
        await api.tabs.update(tabId, { url: APP_URL, active: true });
        return { ok: true };
      } catch {
        if (tabId !== undefined) {
          await storage.remove(key(tabId)).catch(() => {});
          await api.tabs.remove(tabId).catch(() => {});
        }
        return { ok: false };
      }
    }
    if (!["peek-capture", "ack-capture"].includes(message.type) ||
      sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || !isCapturePage(sender.url)) return { ok: false };
    const name = key(sender.tab.id);
    const item = (await storage.get(name))[name];
    if (!item) return { ok: false };
    const payload = normalizeCapture(item.payload);
    if (!payload || !idPattern.test(item.captureId) || item.expiresAt <= now()) {
      await storage.remove(name);
      return { ok: false };
    }
    if (message.type === "peek-capture") return { ok: true, captureId: item.captureId, payload };
    if (message.captureId !== item.captureId) return { ok: false };
    await storage.remove(name);
    return { ok: true };
  }

  // Serialize storage read/modify/write operations, including tab-close cleanup.
  function serial(action) {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
  }

  return {
    handle: (message, sender) => serial(() => handle(message, sender)),
    forget: tabId => serial(() => storage.remove(key(tabId))),
  };
}
