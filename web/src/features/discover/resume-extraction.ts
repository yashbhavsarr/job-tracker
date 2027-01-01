import { boundedPdf, readPdfText } from "./pdf-text";
import { extractSkills } from "./recommendations";

// Process the authorized PDF in the current browser. Never transmit its text
// or store the source bytes. Explicit worker prevents a fake main-thread parser.
export async function skillsFromResume(url: string) {
  const response = await fetch(url, { credentials: "omit", redirect: "error", cache: "no-store",
    referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) });
  const bytes = await boundedPdf(response);
  const pdf = await import("pdfjs-dist");
  const port = new Worker("/jobtrack-pdf-worker-6.5.438.mjs", { type: "module" });
  let worker: ReturnType<typeof pdf.PDFWorker.create> | undefined;
  let task: ReturnType<typeof pdf.getDocument> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    worker = pdf.PDFWorker.create({ port });
    task = pdf.getDocument({ data: bytes, worker, verbosity: 0, useWorkerFetch: false,
      useSystemFonts: false, disableFontFace: true, useWasm: false, enableXfa: false, stopAtErrors: true });
    const result = await Promise.race([
      readPdfText(task),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("PDF timed out")), 12000); }),
    ]);
    return { skills: extractSkills(result.text), limited: result.limited, hasText: !!result.text.trim() };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (task) void task.destroy().catch(() => {});
    worker?.destroy();
    port.terminate();
  }
}
