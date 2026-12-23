import type { Block, Line, Page } from "./types";

export function splitLines(blocks: Block[]): Line[] {
  return blocks
    .filter((block) => block.text.trim())
    .map((block, index) => ({
      id: `b${index}`,
      text: block.text.trim(),
      kind: block.kind,
      chapter: block.chapter,
    }));
}

function lineBase(id: string): string {
  return id.split(":")[0] ?? id;
}

function lineOffset(id: string): number {
  const raw = id.split(":")[1];
  return raw ? Number(raw) || 0 : 0;
}

function pageFrom(slice: Line[], index: number): Page {
  const chapter = [...slice].reverse().find((line) => line.kind === "title" || line.kind === "part")?.text
    ?? slice.find((line) => line.chapter)?.chapter
    ?? null;
  return {
    index,
    lines: slice,
    chapter,
    text: slice.map((line) => line.text).join("\n"),
  };
}

export function packPages(lines: Line[], heights: number[], pageH: number, startId?: string | null): Page[] {
  const pages: Page[] = [];
  const limit = Math.max(180, pageH);
  let i = 0;
  while (i < lines.length) {
    const start = i;
    let used = 0;
    while (i < lines.length) {
      const h = Math.max(12, heights[i] ?? 28);
      if (startId && lines[i]?.id === startId && i > start) break;
      if (i > start && startsNewChapter(lines.slice(start, i), lines[i]!)) break;
      if (used + h > limit && i > start) break;
      used += h;
      i++;
      if (h > limit) break;
    }
    pages.push(pageFrom(lines.slice(start, i), pages.length));
  }
  return pages;
}

function canSplit(kind: Line["kind"]): boolean {
  return kind === "paragraph" || kind === "epigraph" || kind === "poem" || kind === "subtitle";
}

function isChapterHeading(kind: Line["kind"]): boolean {
  return kind === "title" || kind === "part";
}

function startsNewChapter(slice: Line[], line: Line): boolean {
  if (!slice.length || !isChapterHeading(line.kind)) return false;
  return slice.some((item) => !isChapterHeading(item.kind) && item.kind !== "subtitle");
}

function splitTextToHeight(
  line: Line,
  maxH: number,
  measure: (line: Line) => number,
): { head: Line; tail: Line } | null {
  if (maxH < 18 || line.text.length < 12) return null;
  const words = line.text.split(/(\s+)/);
  if (words.length < 3) return null;
  let lo = 1;
  let hi = words.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const text = words.slice(0, mid).join("").trim();
    if (!text) {
      lo = mid + 1;
      continue;
    }
    const height = measure({ ...line, text });
    if (height <= maxH) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (best <= 0 || best >= words.length) return null;
  const headText = words.slice(0, best).join("").trim();
  const tailText = words.slice(best).join("").trim();
  if (!headText || !tailText) return null;
  const offset = line.text.indexOf(tailText);
  return {
    head: { ...line, text: headText },
    tail: {
      ...line,
      id: `${lineBase(line.id)}:${offset >= 0 ? offset : headText.length}`,
      text: tailText,
      continued: true,
    },
  };
}

export function fillPages(
  lines: Line[],
  pageH: number,
  measure: (line: Line) => number,
): Page[] {
  const pages: Page[] = [];
  const limit = Math.max(180, pageH);
  const queue = [...lines];
  let i = 0;
  while (i < queue.length) {
    const slice: Line[] = [];
    let used = 0;
    const pageStart = i;
    while (i < queue.length) {
      const line = queue[i];
      if (!line) break;
      if (startsNewChapter(slice, line)) break;
      const height = Math.max(12, measure(line));
      if (used + height <= limit) {
        slice.push(line);
        used += height;
        i++;
        continue;
      }
      const remain = limit - used;
      if (canSplit(line.kind) && remain >= 36) {
        const split = splitTextToHeight(line, remain, measure);
        if (split) {
          slice.push(split.head);
          queue[i] = split.tail;
          break;
        }
      }
      if (!slice.length) {
        slice.push(line);
        i++;
      }
      break;
    }
    if (!slice.length) {
      if (i === pageStart) break;
      continue;
    }
    pages.push(pageFrom(slice, pages.length));
  }
  return pages;
}

export function findPageForAnchor(pages: Page[], anchor: string | null, startText?: string | null): number {
  if (startText) {
    const source = startText.trim();
    for (const size of [72, 48, 32, 20]) {
      const needle = source.slice(0, size);
      if (needle.length < 12) continue;
      const starts = pages.findIndex((page) => page.lines[0]?.text.trim().startsWith(needle) || page.text.trim().startsWith(needle));
      if (starts >= 0) return starts;
      const contains = pages.findIndex((page) => page.lines.some((line) => line.text.includes(needle)) || page.text.includes(needle));
      if (contains >= 0) return contains;
    }
  }
  if (!anchor) return -1;
  const exact = pages.findIndex((page) => page.lines[0]?.id === anchor);
  if (exact >= 0) return exact;
  const base = lineBase(anchor);
  const offset = lineOffset(anchor);
  const started = pages.findIndex((page) => {
    const first = page.lines[0];
    if (!first || lineBase(first.id) !== base) return false;
    const firstOffset = lineOffset(first.id);
    if (offset === 0) return firstOffset === 0 && !first.continued;
    return Boolean(first.continued) && Math.abs(firstOffset - offset) <= 48;
  });
  if (started >= 0) return started;
  return pages.findIndex((page) => page.lines.some((line) => line.id === anchor || lineBase(line.id) === base));
}

export type TocItem = { title: string; pageIndex: number; part: string | null };

export function tableOfContents(pages: Page[]): TocItem[] {
  const items: TocItem[] = [];
  let part: string | null = null;
  const seen = new Set<string>();
  for (const page of pages) {
    for (const line of page.lines) {
      if (line.kind !== "part" && line.kind !== "title") continue;
      if (line.text.length > 64) continue;
      if (line.kind === "part") part = line.text;
      const key = `${part ?? ""}|${line.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ title: line.text, pageIndex: page.index, part: line.kind === "part" ? null : part });
    }
  }
  return items;
}
