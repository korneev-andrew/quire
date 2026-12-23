export type ThemeName = "light" | "dark" | "paper";
export type LangCode = "en" | "ru" | "es" | "de" | "fr";

export type Prefs = {
  theme: ThemeName;
  lang: LangCode;
  scale: number;
};

const KEY = "quire:prefs";
/* First paint uses the same key in public/prefs-boot.js. */

export const LANGS: { id: LangCode; label: string }[] = [
  { id: "en", label: "EN" },
  { id: "ru", label: "RU" },
  { id: "es", label: "ES" },
  { id: "de", label: "DE" },
  { id: "fr", label: "FR" },
];

export const THEMES: ThemeName[] = ["light", "dark", "paper"];
export const SCALES = [0.9, 1, 1.15, 1.3];

export function defaultPrefs(): Prefs {
  return { theme: "paper", lang: "en", scale: 1 };
}

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultPrefs();
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      theme: THEMES.includes(parsed.theme as ThemeName) ? (parsed.theme as ThemeName) : "paper",
      lang: LANGS.some((item) => item.id === parsed.lang) ? (parsed.lang as LangCode) : "en",
      scale: SCALES.includes(parsed.scale as number) ? (parsed.scale as number) : 1,
    };
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(prefs: Prefs): void {
  localStorage.setItem(KEY, JSON.stringify(prefs));
}

export function applyPrefs(prefs: Prefs): void {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.lang = prefs.lang;
  root.style.setProperty("--scale", String(prefs.scale));
  root.style.colorScheme = prefs.theme === "dark" ? "dark" : "light";
}
