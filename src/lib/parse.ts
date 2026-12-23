import JSZip from "jszip";
import { withCover } from "./cover";
import type { Block, BlockKind, Book } from "./types";

const SAMPLE_TITLE = "Alice's Adventures in Wonderland";

function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, ent: string) => {
    if (ent[0] === "#") {
      const cp = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
    }
    const map: Record<string, string> = {
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
      nbsp: " ",
    };
    return map[ent] ?? full;
  });
}

function norm(s: string): string {
  return decodeEntities(s).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function sliceTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  return re.exec(xml)?.[1] ?? "";
}

function textOnly(xml: string): string {
  return norm(xml.replace(/<[^>]+>/g, " "));
}

function cleanTitle(raw: string, author: string): string {
  let t = raw.trim();
  if (author && t.toLowerCase().startsWith(author.toLowerCase())) {
    t = t.slice(author.length).replace(/^[\s.·—–:-]+/, "");
  }
  t = t.replace(/^Lewis\s+Carroll\s*[.·]\s*/i, "");
  return t || raw || SAMPLE_TITLE;
}

function isPart(text: string): boolean {
  return /^(part|часть)\b/i.test(text);
}

function isBoilerplate(text: string): boolean {
  return /project gutenberg|gutenberg\.org|\[eBook #\d+\]|release date:|most recently updated:|this eBook is for the use of anyone|start of the project gutenberg|end of the project gutenberg|other information and formats|millennium fulcrum/i.test(text)
    || /^(title|author|language|credits|translator|illustrator):\s/i.test(text)
    || /^contents$/i.test(text)
    || /^by\s+[A-Z]/.test(text)
    || /^\[?copyright\b/i.test(text)
    || /^this book is yours$/i.test(text);
}

function isFrontHeading(text: string): boolean {
  const clean = text.replace(/[.:]+$/g, "").trim();
  return /^(preface|introduction|foreword|contents|list of illustrations|illustrations|dedication|acknowledgements?|translator'?s note|frontispiece|titlepage|title page|epigraph|cover|this book is yours)$/i.test(clean)
    || /project gutenberg/i.test(text)
    || /^title\s*:/i.test(text);
}

function isStoryHeading(block: Block): boolean {
  if (isFrontHeading(block.text)) return false;
  if (/^(chapter|letter|глава)\b/i.test(block.text)) return true;
  if (/^[IVXLC]+[.:]\s+\S/.test(block.text)) return true;
  if ((block.kind === "title" || block.kind === "part") && /^[IVXLC]+$/i.test(block.text)) return true;
  return (block.kind === "title" || block.kind === "part") && /^(part|book|часть)\b/i.test(block.text);
}

function opensIntoProse(blocks: Block[], index: number): boolean {
  for (let i = index + 1; i < Math.min(blocks.length, index + 8); i++) {
    if (isStoryHeading(blocks[i])) return false;
    if (blocks[i].text.length >= 80) return true;
  }
  return false;
}

type EpubHtmlNode = { tag: string; text: string };

function readEpubHtml(xml: string): { bodyType: string; nodes: EpubHtmlNode[] } {
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xml, "text/html");
    const bodyType = `${doc.body?.getAttribute("epub:type") ?? ""} ${doc.body?.getAttribute("type") ?? ""}`;
    const nodes = [...(doc.body?.querySelectorAll("h1,h2,h3,h4,p,blockquote,li") ?? [])].map((node) => ({
      tag: node.tagName.toLowerCase(),
      text: node.textContent ?? "",
    }));
    return { bodyType, nodes };
  }
  const bodyAttrs = /<body\b([^>]*)>/i.exec(xml)?.[1] ?? "";
  const bodyType = `${/epub:type\s*=\s*["']([^"']+)["']/i.exec(bodyAttrs)?.[1] ?? ""} ${/(?:^|\s)type\s*=\s*["']([^"']+)["']/i.exec(bodyAttrs)?.[1] ?? ""}`;
  const nodes: EpubHtmlNode[] = [];
  const re = /<(h[1-4]|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) {
    nodes.push({ tag: match[1].toLowerCase(), text: match[2].replace(/<[^>]+>/g, " ") });
  }
  return { bodyType, nodes };
}

function trimFrontMatter(blocks: Block[]): Block[] {
  const story = blocks.findIndex((block, index) => isStoryHeading(block) && opensIntoProse(blocks, index));
  if (story > 0) return blocks.slice(story);
  const start = blocks.findIndex((block, index) => {
    const next = blocks[index + 1];
    if (!next || next.kind !== "paragraph" || next.text.length < 80) return false;
    if (isFrontHeading(block.text)) return false;
    return block.kind === "title" || block.kind === "part" || /^(chapter|part|book|глава|часть)\b/i.test(block.text);
  });
  return start > 0 ? blocks.slice(start) : blocks;
}

function mimeFromName(name: string, fallback = "image/jpeg"): string {
  if (/\.png$/i.test(name)) return "image/png";
  if (/\.gif$/i.test(name)) return "image/gif";
  if (/\.webp$/i.test(name)) return "image/webp";
  if (/\.svg$/i.test(name)) return "image/svg+xml";
  if (/\.jpe?g$/i.test(name)) return "image/jpeg";
  return fallback;
}

function fb2Cover(xml: string): string | undefined {
  const href = /<coverpage\b[^>]*>[\s\S]*?<image\b[^>]*(?:l:)?href\s*=\s*["']#?([^"']+)["']/i.exec(xml)?.[1];
  if (!href) return undefined;
  const id = href.replace(/^#/, "");
  const binary = new RegExp(`<binary\\b([^>]*\\bid\\s*=\\s*["']${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*)>([\\s\\S]*?)</binary>`, "i").exec(xml);
  if (!binary) return undefined;
  const mime = /content-type\s*=\s*["']([^"']+)["']/i.exec(binary[1])?.[1] || mimeFromName(id);
  const data = binary[2].replace(/\s+/g, "");
  return data ? `data:${mime};base64,${data}` : undefined;
}

async function epubCover(zip: JSZip, opf: string, base: string): Promise<string | undefined> {
  const items = [...opf.matchAll(/<item\b([^>]*)\/?>/gi)].map((match) => match[1]);
  const coverId = /<meta\b[^>]*name\s*=\s*["']cover["'][^>]*content\s*=\s*["']([^"']+)["']/i.exec(opf)?.[1]
    ?? /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']cover["']/i.exec(opf)?.[1];
  const picked = items.find((attrs) => /properties\s*=\s*["'][^"']*cover-image/i.test(attrs))
    ?? items.find((attrs) => coverId && new RegExp(`\\bid\\s*=\\s*["']${coverId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "i").test(attrs))
    ?? items.find((attrs) => /href\s*=\s*["'][^"']*cover[^"']*\.(jpe?g|png|gif|webp)/i.test(attrs));
  if (!picked) return undefined;
  const href = /href\s*=\s*["']([^"']+)["']/i.exec(picked)?.[1];
  if (!href) return undefined;
  const path = decodeURIComponent(href);
  const file = zip.file(base + path) ?? zip.file(path);
  if (!file) return undefined;
  const mime = /media-type\s*=\s*["']([^"']+)["']/i.exec(picked)?.[1] || mimeFromName(path);
  const data = await file.async("base64");
  return data ? `data:${mime};base64,${data}` : undefined;
}

export function parseFb2(xml: string, sourceName: string): Book {
  const cover = fb2Cover(xml);
  const stripped = xml.replace(/<binary\b[^>]*>[\s\S]*?<\/binary>/gi, "");
  const titleInfo = sliceTag(stripped, "title-info");
  const first = textOnly(sliceTag(titleInfo, "first-name"));
  const last = textOnly(sliceTag(titleInfo, "last-name"));
  const author = [first, last].filter(Boolean).join(" ") || "Unknown author";
  const rawTitle = textOnly(sliceTag(titleInfo, "book-title"));
  const dateRaw = sliceTag(titleInfo, "date") || sliceTag(sliceTag(stripped, "document-info"), "date");
  const yearMatch = /(?:value="|(?:^|>))[^0-9]*(\d{4})/.exec(dateRaw) || /(\d{4})/.exec(textOnly(dateRaw));
  const lang = textOnly(sliceTag(titleInfo, "lang")) || "en";

  const blocks: Block[] = [];
  const stack: string[] = [];
  let body: "out" | "main" | "skip" = "out";
  let mode: "none" | "p" | "title" | "subtitle" | "verse" | "cite" = "none";
  let buf = "";
  let chapter: string | null = null;
  let n = 0;

  const push = (kind: BlockKind, text: string) => {
    const clean = norm(text);
    if (!clean) return;
    if (kind === "title" || kind === "part") chapter = clean;
    blocks.push({ id: `b${n++}`, kind, text: clean, chapter });
  };

  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(stripped))) {
    if (match[4] != null) {
      if (body === "main" && mode !== "none") buf += match[4];
      continue;
    }
    const closing = match[1] === "/";
    const name = match[2].toLowerCase().replace(/^l:/, "");
    const attrs = match[3] ?? "";
    const self = /\/>\s*$/.test(match[0]) || /\/\s*$/.test(attrs);

    if (!closing) {
      stack.push(name);
      if (name === "body") {
        const notes = /name\s*=\s*["']notes["']/i.test(attrs) || /name\s*=\s*["']comments["']/i.test(attrs);
        const open: "main" | "skip" = notes || body !== "out" ? "skip" : "main";
        body = open;
      } else if (body === "main") {
        if (name === "title" && mode === "none") {
          mode = "title";
          buf = "";
        } else if (name === "subtitle" && mode === "none") {
          mode = "subtitle";
          buf = "";
        } else if (name === "v" && mode === "none") {
          mode = "verse";
          buf = "";
        } else if ((name === "cite" || name === "epigraph") && mode === "none") {
          mode = "cite";
          buf = "";
        } else if (name === "p" && mode === "none") {
          mode = "p";
          buf = "";
        }
      }
      if (self) stack.pop();
      continue;
    }

    if (body === "main") {
      if (name === "title" && mode === "title") {
        const text = norm(buf);
        push(isPart(text) ? "part" : "title", text);
        mode = "none";
        buf = "";
      } else if (name === "subtitle" && mode === "subtitle") {
        push("subtitle", buf);
        mode = "none";
        buf = "";
      } else if (name === "v" && mode === "verse") {
        push("poem", buf);
        mode = "none";
        buf = "";
      } else if ((name === "cite" || name === "epigraph") && mode === "cite") {
        push("epigraph", buf);
        mode = "none";
        buf = "";
      } else if (name === "p" && mode === "p") {
        push("paragraph", buf);
        mode = "none";
        buf = "";
      }
    }
    if (stack.length && stack[stack.length - 1] === name) stack.pop();
    else {
      const at = stack.lastIndexOf(name);
      if (at >= 0) stack.splice(at);
    }
    if (name === "body") body = "out";
  }

  if (!blocks.length) throw new Error("This FB2 file has no readable text.");

  const title = cleanTitle(rawTitle, author);
  return {
    title,
    author,
    year: yearMatch?.[1] ?? "",
    lang,
    sourceName,
    blocks,
    cover: withCover(title, author, cover),
  };
}

export function parseTxt(text: string, sourceName: string): Book {
  const cleaned = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const chunks = cleaned.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  const first = chunks[0] ?? sourceName;
  const title = first.length < 80 ? first : sourceName.replace(/\.[^.]+$/, "");
  const blocks: Block[] = chunks.map((part, i) => ({
    id: `t${i}`,
    kind: i === 0 && part.length < 80 ? "title" : "paragraph",
    text: part,
    chapter: null,
  }));
  let chapter: string | null = null;
  for (const block of blocks) {
    if (block.kind === "title") chapter = block.text;
    block.chapter = chapter;
  }
  if (!blocks.length) throw new Error("This text file is empty.");
  return { title, author: "", year: "", lang: "en", sourceName, blocks, cover: withCover(title, "") };
}

function decodeBuffer(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  const bad = utf8.match(/\uFFFD/g)?.length ?? 0;
  if (bad > 8) {
    try {
      return new TextDecoder("windows-1251").decode(buf);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

async function parseEpub(buf: ArrayBuffer, sourceName: string): Promise<Book> {
  const zip = await JSZip.loadAsync(buf);
  const container = await zip.file("META-INF/container.xml")?.async("string");
  if (!container) throw new Error("This is not an EPUB: container.xml is missing.");
  const root = /full-path\s*=\s*["']([^"']+)["']/i.exec(container)?.[1];
  if (!root) throw new Error("This EPUB does not name a root file.");
  const opf = await zip.file(root)?.async("string");
  if (!opf) throw new Error("Could not read the EPUB package file.");
  const base = root.includes("/") ? root.slice(0, root.lastIndexOf("/") + 1) : "";
  const title = textOnly(sliceTag(opf, "dc:title")) || sourceName.replace(/\.[^.]+$/, "");
  const author = textOnly(sliceTag(opf, "dc:creator"));
  const lang = textOnly(sliceTag(opf, "dc:language")) || "en";
  const cover = await epubCover(zip, opf, base);
  const manifest = new Map<string, string>();
  const itemRe = /<item\b([^>]*)\/?>/gi;
  let item: RegExpExecArray | null;
  while ((item = itemRe.exec(opf))) {
    const id = /id\s*=\s*["']([^"']+)["']/i.exec(item[1])?.[1];
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(item[1])?.[1];
    if (id && href) manifest.set(id, decodeURIComponent(href));
  }
  const spine: string[] = [];
  const refRe = /<itemref\b[^>]*idref\s*=\s*["']([^"']+)["'][^>]*\/?>/gi;
  let ref: RegExpExecArray | null;
  while ((ref = refRe.exec(opf))) spine.push(ref[1]);

  const blocks: Block[] = [];
  let n = 0;
  let chapter: string | null = null;
  for (const id of spine) {
    const href = manifest.get(id);
    if (!href) continue;
    if (/cover|wrap|nav|toc|titlepage|public-domain|frontispiece|halftitle|epigraph|dedication|loi|donate|acknowledg/i.test(href) && !/chapter|part/i.test(href)) continue;
    const file = zip.file(base + href) ?? zip.file(href);
    if (!file) continue;
    const xml = await file.async("string");
    const { bodyType, nodes } = readEpubHtml(xml);
    if (/\b(frontmatter|backmatter)\b/i.test(bodyType)) continue;
    nodes.forEach((node) => {
      const text = norm(node.text);
      if (!text || isBoilerplate(text)) return;
      const tag = node.tag;
      let kind: BlockKind = "paragraph";
      if (tag.startsWith("h")) kind = isPart(text) ? "part" : "title";
      else if (tag === "blockquote") kind = "epigraph";
      if (kind === "title" || kind === "part") chapter = text;
      blocks.push({ id: `e${n++}`, kind, text, chapter });
    });
  }
  const trimmed = trimFrontMatter(blocks);
  if (!trimmed.length) throw new Error("This EPUB has no readable paragraphs.");
  return { title, author, year: "", lang, sourceName, blocks: trimmed, cover: withCover(title, author, cover) };
}

async function parseZip(buf: ArrayBuffer, sourceName: string): Promise<Book> {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files);
  const fb2 = names.find((n) => /\.fb2$/i.test(n) && !zip.files[n].dir);
  if (fb2) {
    const xml = await zip.files[fb2].async("string");
    return parseFb2(xml, sourceName);
  }
  if (names.some((n) => n === "META-INF/container.xml")) return parseEpub(buf, sourceName);
  const txt = names.find((n) => /\.(txt|text|md)$/i.test(n) && !zip.files[n].dir);
  if (txt) return parseTxt(await zip.files[txt].async("string"), sourceName);
  throw new Error("This archive has no FB2, EPUB, or TXT file.");
}

export async function parseBook(name: string, buf: ArrayBuffer): Promise<Book> {
  const lower = name.toLowerCase();
  const bytes = new Uint8Array(buf);
  const zip = bytes.length > 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (lower.endsWith(".epub") || (zip && !lower.endsWith(".fb2"))) {
    if (lower.endsWith(".fb2.zip") || lower.endsWith(".zip")) return parseZip(buf, name);
    if (zip && lower.endsWith(".epub")) return parseEpub(buf, name);
    if (zip) return parseZip(buf, name);
  }
  if (lower.endsWith(".pdf")) {
    const { parsePdf } = await import("./pdf");
    return parsePdf(buf, name);
  }
  const text = decodeBuffer(buf);
  if (lower.endsWith(".txt") || lower.endsWith(".text") || lower.endsWith(".md")) return parseTxt(text, name);
  if (text.includes("<FictionBook") || text.includes("<fictionbook") || lower.endsWith(".fb2")) return parseFb2(text, name);
  if (zip) return parseZip(buf, name);
  return parseTxt(text, name);
}

export const SAMPLE_ASSET = "/starter-books/alices-adventures-in-wonderland-lewis-carroll.epub";
