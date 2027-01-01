import { useState } from "react";
import { captureLimit, parseJobCapture, postingUrl, type CaptureDraft } from "./quick-capture";

export function CapturePanel({ busy, apply }: { busy: boolean; apply: (fields: CaptureDraft) => void }) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function fill() {
    setError("");
    setMessage("");
    if (url.trim() && !postingUrl(url)) {
      setError("Enter a valid HTTP or HTTPS job link without credentials.");
      return;
    }
    if (!text.trim() && !url.trim()) {
      setError("Paste a job posting or link first.");
      return;
    }
    const fields = parseJobCapture(text, url);
    apply(fields);
    setMessage("Draft filled where possible. Review the details and choose Saved or Applied before saving.");
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-line bg-paper p-4 text-sm">
      <p>Paste a job posting or link. Recognized labels such as Company, Job title, Location and Work mode fill the draft. A link alone does not fetch the posting.</p>
      <label className="block">Job posting text
        <textarea className="field" rows={4} maxLength={captureLimit} value={text} disabled={busy}
          onChange={event => setText(event.target.value)} placeholder={"Company: Example\nJob title: Developer\nLocation: Ahmedabad\nWork mode: Hybrid"} />
      </label>
      <label className="block">Job link (optional)
        <input className="field" type="url" maxLength={2048} value={url} disabled={busy}
          onChange={event => setUrl(event.target.value)} placeholder="https://…" />
      </label>
      <button type="button" className="secondary" disabled={busy} onClick={fill}>Fill application details</button>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
