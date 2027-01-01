import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const info = require("pdfjs-dist/package.json");
if (info.version !== "6.5.438") throw new Error("Update the PDF worker filename alongside the pinned dependency.");
const output = new URL("../public/", import.meta.url);
mkdirSync(output, { recursive: true });
copyFileSync(require.resolve("pdfjs-dist/build/pdf.worker.min.mjs"), new URL("jobtrack-pdf-worker-6.5.438.mjs", output));
