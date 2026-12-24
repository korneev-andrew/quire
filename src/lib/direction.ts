import type { LangCode } from "./prefs";
import type { Page } from "./types";

export const PROMPT_VERSION = 16;

export const SCENE_WEIGHTS = {
  page: 0.5,
  chapter: 0.25,
  title: 0.15,
  author: 0.1,
} as const;

const LANGUAGE_NAMES: Record<LangCode, string> = {
  en: "English",
  ru: "Russian",
  es: "Spanish",
  de: "German",
  fr: "French",
};

export function isLangCode(value: string): value is LangCode {
  return value === "en" || value === "ru" || value === "es" || value === "de" || value === "fr";
}

export function languageName(lang: string): string {
  return isLangCode(lang) ? LANGUAGE_NAMES[lang] : LANGUAGE_NAMES.en;
}

export function clipText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return text.length <= max ? text : text.slice(0, max);
}

export function chapterLabel(page: Page | undefined, fallback: string): string {
  const label = page?.chapter?.trim();
  return label || fallback;
}

export function chapterBounds(pages: Page[], index: number): { start: number; end: number; label: string } {
  const label = pages[index]?.chapter?.trim() ?? "";
  let start = index;
  while (start > 0 && (pages[start - 1]?.chapter?.trim() ?? "") === label) start -= 1;
  let end = index;
  while (end + 1 < pages.length && (pages[end + 1]?.chapter?.trim() ?? "") === label) end += 1;
  return { start, end, label };
}

export function chapterDigest(pages: Page[], start: number, end: number, max = 2400): string {
  const parts: string[] = [];
  for (let i = start; i <= end; i += 1) {
    const text = pages[i]?.text.trim();
    if (text) parts.push(text);
  }
  const full = parts.join("\n\n");
  if (full.length <= max) return full;
  const third = Math.max(400, Math.floor(max / 3));
  const head = full.slice(0, third);
  const midStart = Math.max(0, Math.floor(full.length / 2) - Math.floor(third / 2));
  const mid = full.slice(midStart, midStart + third);
  const tail = full.slice(-third);
  return `${head}\n…\n${mid}\n…\n${tail}`.slice(0, max);
}

const SALT_KEY = "quire:art-salt";

export function artSalt(): number {
  try {
    const raw = Number(localStorage.getItem(SALT_KEY));
    if (Number.isFinite(raw) && raw > 0) return raw >>> 0;
    const next = (Math.floor(Math.random() * 1_000_000_000) || 1) >>> 0;
    localStorage.setItem(SALT_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}
