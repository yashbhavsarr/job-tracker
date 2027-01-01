(() => {
  const origin = "https://jobtrack-v2-one.vercel.app";
  const path = "/dashboard/applications";
  const validId = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
  const atCapturePage = () => location.origin === origin && location.pathname === path;
  window.addEventListener("message", async event => {
    if (event.source !== window || event.origin !== origin || !atCapturePage()) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;
    try {
      if (data.type === "JOBTRACK_BROWSER_CAPTURE_REQUEST" && validId(data.nonce)) {
        const result = await chrome.runtime.sendMessage({ type: "peek-capture" });
        if (result?.ok && atCapturePage()) window.postMessage({
          type: "JOBTRACK_BROWSER_CAPTURE_RESPONSE", nonce: data.nonce,
          captureId: result.captureId, payload: result.payload,
        }, origin);
      } else if (data.type === "JOBTRACK_BROWSER_CAPTURE_ACK" && validId(data.captureId)) {
        await chrome.runtime.sendMessage({ type: "ack-capture", captureId: data.captureId });
      }
    } catch { /* Extension may have been reloaded. Manual import remains available. */ }
  });
})();
