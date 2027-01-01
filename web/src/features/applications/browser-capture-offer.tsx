import { useEffect, useState } from "react";
import { browserCapture } from "./browser-capture";
import type { CaptureDraft } from "./quick-capture";

export function BrowserCaptureOffer({ busy, apply }: { busy: boolean; apply: (fields: CaptureDraft) => void }) {
  const [offer, setOffer] = useState<ReturnType<typeof browserCapture>>(null);

  useEffect(() => {
    if (!globalThis.crypto?.randomUUID) return;
    const nonce = crypto.randomUUID();
    function receive(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const result = browserCapture(event.data, nonce);
      if (result) setOffer(result);
    }
    window.addEventListener("message", receive);
    window.postMessage({ type: "JOBTRACK_BROWSER_CAPTURE_REQUEST", nonce }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);

  if (!offer) return null;
  function finish(use: boolean) {
    if (!offer) return;
    if (use) apply(offer.fields);
    window.postMessage({ type: "JOBTRACK_BROWSER_CAPTURE_ACK", captureId: offer.captureId }, window.location.origin);
    setOffer(null);
  }
  return (
    <section aria-label="Browser capture" className="space-y-2 rounded-xl border border-brand bg-panel p-3">
      <p className="font-semibold">Browser capture ready</p>
      <p className="wrap-anywhere">{[offer.fields.role, offer.fields.company].filter(Boolean).join(" · ") || "Job link only"}</p>
      <p className="text-muted wrap-anywhere">{offer.fields.url}</p>
      <p className="text-muted">Review the draft before saving. Capturing a job does not mark it as applied.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="primary" disabled={busy} onClick={() => finish(true)}>Use browser capture</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => finish(false)}>Discard capture</button>
      </div>
    </section>
  );
}
