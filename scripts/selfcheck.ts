import { readFileSync } from "node:fs";
import { directPage, styleFromBatch } from "../src/lib/direct";
import { packPages, splitLines } from "../src/lib/paginate";
import { parseFb2 } from "../src/lib/parse";

const path = "public/__cursor/assets/Lewis Carroll - Alice's Adventures in Wonderland.fb2";
const xml = readFileSync(path, "utf8");
const book = parseFb2(xml, path);
if (!book.title.includes("Alice")) throw new Error(`title: ${book.title}`);
if (!book.author.includes("Carroll")) throw new Error(`author: ${book.author}`);
if (book.lang !== "en") throw new Error(`lang: ${book.lang}`);
if (book.blocks.length < 200) throw new Error(`blocks: ${book.blocks.length}`);
const lines = splitLines(book.blocks);
const heights = lines.map((line) => (line.kind === "title" || line.kind === "part" ? 48 : 32 + Math.min(80, line.text.length / 8)));
const pages = packPages(lines, heights, 460);
const batch = pages.filter((page) => page.text.length > 180).slice(0, 6).map((page) => page.text);
const style = styleFromBatch(batch);
const scenes = pages.slice(0, 24).map((page) => directPage(page.text, page.index, style, 7));
const setpieces = scenes.filter((scene) => scene.setpiece);
console.log(JSON.stringify({
  title: book.title,
  author: book.author,
  year: book.year,
  lang: book.lang,
  blocks: book.blocks.length,
  lines: lines.length,
  pages: pages.length,
  style: { name: style.paletteName, motifs: style.motifs, summary: style.summary, light: style.lighting, weather: style.weatherBias },
  setpieces: setpieces.map((scene) => ({ index: scene.pageIndex, type: scene.setpiece?.type, setting: scene.setting })),
  sample: scenes.slice(0, 6).map((scene) => ({
    index: scene.pageIndex,
    setting: scene.setting,
    figures: scene.figures.map((figure) => figure.kind),
    weather: scene.weather,
    arch: scene.architecture,
    setpiece: scene.setpiece?.type ?? null,
  })),
}, null, 2));
if (style.paletteName !== "wonder") throw new Error(`style missed the book: ${style.paletteName}`);
if (!setpieces.length) throw new Error("no setpiece in the opening");
