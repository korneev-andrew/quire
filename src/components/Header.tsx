"use client";

import Link from "next/link";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { LANGS, SCALES, THEMES, type LangCode, type ThemeName } from "@/lib/prefs";
import { GearIcon } from "./icons";
import { usePrefs } from "./PrefsProvider";

export function Header({
  book,
}: {
  book?: { title: string; author: string } | null;
}) {
  const { prefs, setPrefs } = usePrefs();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const copy = t(prefs.lang);
  const scale = prefs.scale;

  const setTheme = (theme: ThemeName) => setPrefs((current) => ({ ...current, theme }));
  const setLang = (lang: LangCode) => setPrefs((current) => ({ ...current, lang }));
  const cycleScale = () => setPrefs((current) => {
    const at = SCALES.indexOf(current.scale);
    return { ...current, scale: SCALES[(at + 1) % SCALES.length] ?? 1 };
  });

  return (
    <>
      <header className="site-header">
        <Link href="/" className="logo-lockup">
          <img src="/logo-mark.png" alt="" />
          <span>{copy.app}</span>
        </Link>
        {book ? (
          <div className="header-book">
            <span className="header-author">{book.author}</span>
            <span className="header-title">{book.title}</span>
          </div>
        ) : null}
        <div className={`header-picks${settingsOpen ? " is-open" : ""}`}>
          <label>
            <span className="sr-only">{copy.language}</span>
            <select data-testid="lang-picker" value={prefs.lang} onChange={(event) => setLang(event.target.value as LangCode)} aria-label={copy.language}>
              {LANGS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">{copy.theme}</span>
            <select data-testid="theme-picker" value={prefs.theme} onChange={(event) => setTheme(event.target.value as ThemeName)} aria-label={copy.theme}>
              {THEMES.map((theme) => (
                <option key={theme} value={theme}>
                  {theme === "light" ? copy.themeLight : theme === "dark" ? copy.themeDark : copy.themePaper}
                </option>
              ))}
            </select>
          </label>
          <button type="button" data-testid="font-picker" onClick={cycleScale} aria-label={copy.fontSize}>
            {scale === 1 ? "Aa" : scale < 1 ? "Aa-" : scale > 1.15 ? "Aa++" : "Aa+"}
          </button>
        </div>
        <button
          type="button"
          className="header-gear"
          data-testid="settings-toggle"
          aria-label={copy.settings}
          aria-expanded={settingsOpen}
          title={copy.settings}
          onClick={() => setSettingsOpen((value) => !value)}
        >
          <GearIcon />
        </button>
      </header>
      {settingsOpen ? (
        <button type="button" className="settings-back" aria-label={copy.settings} onClick={() => setSettingsOpen(false)} />
      ) : null}
    </>
  );
}
