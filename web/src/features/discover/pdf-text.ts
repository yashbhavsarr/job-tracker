import type { PDFDocumentLoadingTask } from "pdfjs-dist";

export const pdfLimit = 5 * 1024 * 1024;
export const textLimit = 60000;
export const pageLimit = 10;

export async function boundedPdf(response: Response) {
  if (!response.ok || response.redirected || !response.body ||
    Number(response.headers.get("content-length")) > pdfLimit) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Document unavailable");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > pdfLimit) throw new Error("Document too large");
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw new Error("Not a PDF");
  return bytes;
}

// Real PDF.js loading task, or an isolated mock in logic tests. Only text is read.
export async function readPdfText(task: PDFDocumentLoadingTask) {
  const document = await task.promise;
  let text = "";
  const pages = Math.min(pageLimit, document.numPages);
  for (let index = 1; index <= pages && text.length < textLimit; index++) {
    const page = await document.getPage(index);
    const reader = page.streamTextContent().getReader();
    try {
      while (text.length < textLimit) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if ("str" in item) text += item.str.slice(0, textLimit - text.length) + (item.hasEOL ? "\n" : " ");
          if (text.length >= textLimit) break;
        }
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); page.cleanup(); }
    text += "\n";
  }
  return { text: text.slice(0, textLimit), limited: document.numPages > pageLimit || text.length >= textLimit };
}
