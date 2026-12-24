import type { LangCode } from "./prefs";
import type { Page } from "./types";

export const PROMPT_VERSION = 20;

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

export function nearbyContext(pages: Page[], index: number, max = 1400): string {
  const prev = pages[index - 1]?.text.trim() ?? "";
  const next = pages[index + 1]?.text.trim() ?? "";
  const prevClip = prev.length > 700 ? prev.slice(-700) : prev;
  const nextClip = next.length > 700 ? next.slice(0, 700) : next;
  const parts: string[] = [];
  if (prevClip) parts.push(`Previous page:\n${prevClip}`);
  if (nextClip) parts.push(`Next page:\n${nextClip}`);
  return clipText(parts.join("\n\n"), max);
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
