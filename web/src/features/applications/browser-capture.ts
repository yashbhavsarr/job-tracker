import { captureSource, postingUrl, type CaptureDraft } from "./quick-capture";

const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function browserCapture(value: unknown, nonce: string): { captureId: string; fields: CaptureDraft } | null {
  if (!record(value) || value.type !== "JOBTRACK_BROWSER_CAPTURE_RESPONSE" ||
    value.nonce !== nonce || typeof value.captureId !== "string" || !id.test(value.captureId) ||
    !record(value.payload)) return null;
  const data = value.payload;
  const url = typeof data.url === "string" ? postingUrl(data.url) : "";
  const source = captureSource(url);
  if (!url || !source || !url.startsWith("https://")) return null;
  const fields: CaptureDraft = { url, source };
  for (const [key, limit] of [["company", 120], ["role", 120], ["location", 120], ["description", 4000]] as const) {
    const text = data[key];
    if (typeof text !== "string" || text.length > limit || /\p{Cc}/u.test(text.replace(/\n/g, ""))) return null;
    if (key !== "description" && text.includes("\n")) return null;
    if (text.trim()) fields[key] = text.trim();
  }
  if (data.mode === "Remote" || data.mode === "Hybrid" || data.mode === "On-site") fields.mode = data.mode;
  else if (data.mode !== "") return null;
  return { captureId: value.captureId, fields };
}
