import { useState, useTransition } from "react";
import { BrowserCaptureOffer } from "./browser-capture-offer";
import { planLookup } from "./lookup-target";
import { captureSource, captureLimit, parseJobCapture, postingUrl, type CaptureDraft } from "./quick-capture";
import { lookupJobPosting } from "@/server/job-lookup-actions";
import type { LookupResult } from "@/server/job-lookup";

export function CapturePanel({ busy, apply, initialUrl = "" }: { initialUrl?: string; busy: boolean; apply: (fields: CaptureDraft) => void }) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState(initialUrl);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Extract<LookupResult, { ok: true }> | null>(null);
  const [loading, startLookup] = useTransition();
  const disabled = busy || loading;
  const link = url.trim() || parseJobCapture(text).url || "";
  const supported = !!planLookup(link);
  const provider = captureSource(link);

  function resetFeedback() {
    setPreview(null);
    setError("");
    setMessage("");
  }

  function fill() {
    resetFeedback();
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
    setMessage(fields.company || fields.role
      ? "Review the draft below. Fields you filled were kept."
      : "Check the company and job role below. Add any missing details before saving.");
  }

  function fetchDetails() {
    resetFeedback();
    if (!supported) {
      setError("Paste a valid individual job posting link first.");
      return;
    }
    startLookup(async () => {
      try {
        const result = await lookupJobPosting(link);
        if (result.ok) setPreview(result);
        else setError(result.error);
      } catch {
        setError("Could not retrieve the posting. Paste its text instead.");
      }
    });
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-line bg-paper p-4 text-sm">
      <p>Paste a job header to fill empty fields, or fetch a Greenhouse or Lever posting.</p>
      <BrowserCaptureOffer busy={disabled} apply={fields => {
        resetFeedback();
        setUrl(fields.url ?? "");
        setText("");
        apply(fields);
        setMessage("Browser capture imported. Review details before saving.");
      }} />
      <label className="block">Job link (optional)
        <input className="field" type="url" maxLength={2048} value={url} disabled={disabled}
          onChange={event => { setUrl(event.target.value); resetFeedback(); }} placeholder="https://…" />
      </label>
      <button type="button" className="secondary" disabled={disabled || !supported} onClick={fetchDetails}>Fetch job details</button>
      {link && !supported && <p role="status" className="text-brand">
        {postingUrl(link) ? (provider && provider !== "Company website" ? provider : "This site") +
          " supports link capture only. Paste the company, title and location below to fill the draft." : "Check the job link or leave it blank."}
      </p>}
      {loading && <p role="status">Retrieving posting…</p>}
      {preview && <section className="space-y-2 rounded-xl border border-line bg-panel p-3" aria-label="Fetched job details">
        <p className="font-semibold wrap-anywhere">{preview.fields.role}</p>
        <p className="wrap-anywhere">{preview.fields.company}{preview.companyIsBoardName ? " (board name — verify employer)" : ""}</p>
        <p className="text-muted wrap-anywhere">{[preview.fields.location || "Location not supplied", preview.fields.mode || "Work mode not supplied", preview.provider].join(" · ")}</p>
        <button type="button" className="secondary" disabled={disabled} onClick={() => {
          apply(preview.fields);
          setPreview(null);
          setMessage("Posting imported. Review the employer, description and work mode before saving.");
        }}>Use fetched details</button>
      </section>}
      <label className="block">Job posting text
        <textarea className="field" rows={4} maxLength={captureLimit} value={text} disabled={disabled}
          onChange={event => { setText(event.target.value); resetFeedback(); }} placeholder={"Example Technologies\nSalesforce Developer\nAhmedabad, Gujarat, India\nHybrid"} />
      </label>
      <button type="button" className="primary" disabled={disabled || (!link && !text.trim())} onClick={fill}>Fill application details</button>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
