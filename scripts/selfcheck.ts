import { readFileSync } from "node:fs";
import { packPages, splitLines } from "../src/lib/paginate";
import { parseBook } from "../src/lib/parse";

async function main() {
  const path = "public/starter-books/alices-adventures-in-wonderland-lewis-carroll.epub";
  const bytes = readFileSync(path);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const book = await parseBook(path, buf);
  if (!book.title.includes("Alice")) throw new Error(`title: ${book.title}`);
  if (!book.author.includes("Carroll")) throw new Error(`author: ${book.author}`);
  if (!/^en\b/i.test(book.lang)) throw new Error(`lang: ${book.lang}`);
  if (book.blocks.length < 200) throw new Error(`blocks: ${book.blocks.length}`);
  const lines = splitLines(book.blocks);
  const heights = lines.map((line) => (line.kind === "title" || line.kind === "part" ? 48 : 32 + Math.min(80, line.text.length / 8)));
  const pages = packPages(lines, heights, 460);
  console.log(JSON.stringify({
    title: book.title,
    author: book.author,
    year: book.year,
    lang: book.lang,
    blocks: book.blocks.length,
    lines: lines.length,
    pages: pages.length,
  }, null, 2));
  if (pages.length < 20) throw new Error(`pages: ${pages.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
