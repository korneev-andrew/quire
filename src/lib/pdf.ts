import type { Block, Book } from "./types";

export async function parsePdf(buf: ArrayBuffer, sourceName: string): Promise<Book> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const limit = Math.min(doc.numPages, 2000);
  const blocks: Block[] = [];
  let n = 0;
  let title = "";
  for (let i = 1; i <= limit; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const raw = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!raw) continue;
    if (!title) title = raw.slice(0, 72);
    const parts = raw.split(/(?<=[.!?…])\s+/).map((p) => p.trim()).filter((p) => p.length > 1);
    const chunks = parts.length ? parts : [raw];
    for (const text of chunks) {
      blocks.push({ id: `pdf${n++}`, kind: "paragraph", text, chapter: null });
    }
  }
  if (!blocks.length) {
    throw new Error("This PDF has no text layer. Use a text PDF, not a scan.");
  }
  let cover: string | undefined;
  if (typeof document !== "undefined") {
    try {
      const first = await doc.getPage(1);
      const viewport = first.getViewport({ scale: 0.7 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        await first.render({ canvasContext: ctx, viewport }).promise;
        cover = canvas.toDataURL("image/jpeg", 0.82);
      }
    } catch {
      cover = undefined;
    }
  }
  const bookTitle = title || sourceName.replace(/\.pdf$/i, "");
  const { withCover } = await import("./cover");
  return {
    title: bookTitle,
    author: "",
    year: "",
    lang: "en",
    sourceName,
    blocks,
    cover: withCover(bookTitle, "", cover),
  };
}
