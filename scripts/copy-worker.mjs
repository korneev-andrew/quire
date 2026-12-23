import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const candidates = [
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
];
const from = candidates.find((path) => existsSync(path));
if (!from) {
  console.warn("pdf worker not found, PDF text will be unavailable until pdfjs-dist is installed");
  process.exit(0);
}
const dest = "public/pdf.worker.min.mjs";
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(from, dest);
console.log("copied", from, "->", dest);
