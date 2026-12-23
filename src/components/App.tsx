"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { directWindow } from "@/lib/direct";
import { t } from "@/lib/i18n";
import {
  ensureStarterLibrary,
  getLibraryBytes,
  listLibrary,
  matchesQuery,
  recordFromBook,
  removeLibraryBook,
  saveLibraryBook,
  type LibraryRecord,
} from "@/lib/library";
import { fillPages, findPageForAnchor, splitLines, tableOfContents } from "@/lib/paginate";
import { parseBook } from "@/lib/parse";
import { applyPrefs, LANGS, loadPrefs, savePrefs, SCALES, THEMES, type LangCode, type Prefs, type ThemeName } from "@/lib/prefs";
import type { Book, DirectRequest, DirectResponse, Line, Page, Scene, StyleGuide } from "@/lib/types";
import { Cinema } from "./Cinema";
import { Library } from "./Library";
import { Stage } from "./Stage";

const STORE = "quire:v1";
const LOOKAHEAD = 3;

type Persist = {
  key: string;
  index: number;
  lineId: string | null;
  startText: string | null;
  reading: boolean;
  fullPage: boolean;
};

function loadPersist(): Persist | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Persist>;
    if (!parsed.key) return null;
    return {
      key: parsed.key,
      index: typeof parsed.index === "number" ? parsed.index : 0,
      lineId: typeof parsed.lineId === "string" ? parsed.lineId : null,
      startText: typeof parsed.startText === "string" ? parsed.startText : null,
      reading: parsed.reading !== false,
      fullPage: Boolean(parsed.fullPage),
    };
  } catch {
    return null;
  }
}

function savePersist(payload: Persist): void {
  localStorage.setItem(STORE, JSON.stringify(payload));
}

function openingBatch(pages: Page[]): string[] {
  const batch: string[] = [];
  for (const page of pages.slice(0, 16)) {
    if (page.text.trim().length > 180) batch.push(page.text.slice(0, 1500));
    if (batch.length >= 6) break;
  }
  if (!batch.length && pages[0]) batch.push(pages[0].text.slice(0, 1500));
  return batch;
}

async function direct(body: DirectRequest): Promise<DirectResponse> {
  try {
    const response = await fetch("/api/direct", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as DirectResponse;
  } catch {
    return directWindow(body);
  }
}

function pageBox(body: HTMLElement, fullPage: boolean): { w: number; h: number } {
  const cs = getComputedStyle(body);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const rawH = body.clientHeight - padY;
  const cap = Math.max(160, window.innerHeight - (fullPage ? 48 : 120));
  return {
    w: Math.round(Math.max(180, body.clientWidth - padX)),
    h: Math.round(Math.min(Math.max(160, rawH), cap)),
  };
}

function AiIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.2 13.4 8l4.8 1.4L13.4 10.8 12 15.6 10.6 10.8 5.8 9.4 10.6 8 12 3.2Z" />
      <path d="M18.2 14.2 19 16.6l2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4Z" />
    </svg>
  );
}

function ChaptersIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
    </svg>
  );
}

function CompressIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5 8 12l7 7" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 15.2A3.2 3.2 0 1 0 12 8.8a3.2 3.2 0 0 0 0 6.4Z" />
      <path d="M19.4 13.1v-2.2l-2-.4a5.8 5.8 0 0 0-.5-1.2l1.2-1.6-1.6-1.6-1.6 1.2a5.8 5.8 0 0 0-1.2-.5l-.4-2h-2.2l-.4 2a5.8 5.8 0 0 0-1.2.5L8.1 6.1 6.5 7.7l1.2 1.6a5.8 5.8 0 0 0-.5 1.2l-2 .4v2.2l2 .4c.1.4.3.8.5 1.2L6.5 16.3l1.6 1.6 1.6-1.2c.4.2.8.4 1.2.5l.4 2h2.2l.4-2c.4-.1.8-.3 1.2-.5l1.6 1.2 1.6-1.6-1.2-1.6c.2-.4.4-.8.5-1.2l2-.4Z" />
    </svg>
  );
}

export function App() {
  const [prefs, setPrefs] = useState<Prefs>({ theme: "light", lang: "en", scale: 1 });
  const [library, setLibrary] = useState<LibraryRecord[]>([]);
  const [query, setQuery] = useState("");
  const [book, setBook] = useState<Book | null>(null);
  const [bookKey, setBookKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hot, setHot] = useState(false);
  const [pages, setPages] = useState<Page[]>([]);
  const [index, setIndex] = useState(0);
  const [style, setStyle] = useState<StyleGuide | null>(null);
  const [scenes, setScenes] = useState<Map<string, Scene>>(new Map());
  const [bumps, setBumps] = useState<Record<number, number>>({});
  const [salt, setSalt] = useState(1);
  const [tocOpen, setTocOpen] = useState(false);
  const [fullPage, setFullPage] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [turn, setTurn] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const holdPersist = useRef(true);
  const resumeTried = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const indexRef = useRef(0);
  const pagesRef = useRef<Page[]>([]);
  const anchorRef = useRef<string | null>(null);
  const startTextRef = useRef<string | null>(null);
  const fullPageRef = useRef(false);
  indexRef.current = index;
  pagesRef.current = pages;
  fullPageRef.current = fullPage;
  const copy = t(prefs.lang);
  const scale = prefs.scale;

  const refreshLibrary = useCallback(async () => {
    setLibrary(await listLibrary());
  }, []);

  useEffect(() => {
    const next = loadPrefs();
    setPrefs(next);
    applyPrefs(next);
    const saved = sessionStorage.getItem("quire-salt");
    if (saved) setSalt(Number(saved) || 1);
    else {
      const saltNext = Math.floor(Math.random() * 1_000_000_000);
      sessionStorage.setItem("quire-salt", String(saltNext));
      setSalt(saltNext);
    }
    void (async () => {
      try {
        setLibrary(await ensureStarterLibrary());
        const saved = loadPersist();
        if (!resumeTried.current && saved?.reading && saved.key) {
          resumeTried.current = true;
          anchorRef.current = saved.lineId;
          startTextRef.current = saved.startText;
          if (saved.fullPage) setFullPage(true);
          await openLibraryBook(saved.key);
        } else {
          holdPersist.current = false;
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t(next.lang).openFailed);
        holdPersist.current = false;
      } finally {
        setBusy(null);
      }
    })();
  }, []);

  useEffect(() => {
    applyPrefs(prefs);
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    document.title = book ? `${book.title} — ${copy.app}` : copy.app;
  }, [book, copy.app]);

  useEffect(() => {
    if (holdPersist.current) return;
    if (!bookKey) {
      const saved = loadPersist();
      if (saved) savePersist({ ...saved, reading: false, fullPage: false });
      return;
    }
    if (!pages.length) return;
    const lineId = pages[index]?.lines[0]?.id ?? anchorRef.current;
    const startText = pages[index]?.lines[0]?.text ?? null;
    anchorRef.current = lineId ?? null;
    savePersist({ key: bookKey, index, lineId: lineId ?? null, startText, reading: true, fullPage });
  }, [bookKey, index, pages, fullPage]);

  const openBook = useCallback((next: Book, key: string) => {
    restored.current = false;
    holdPersist.current = true;
    const saved = loadPersist();
    if (saved?.key === key) {
      anchorRef.current = saved.lineId;
      startTextRef.current = saved.startText;
    } else {
      anchorRef.current = null;
      startTextRef.current = null;
    }
    setBook(next);
    setBookKey(key);
    setPages([]);
    setScenes(new Map());
    setStyle(null);
    setBumps({});
    setIndex(saved?.key === key ? saved.index : 0);
    setTocOpen(false);
    if (!(saved?.key === key && saved.fullPage && saved.reading)) setFullPage(false);
    setSceneOpen(false);
    setError(null);
    setTurn((value) => value + 1);
  }, []);

  const openLibraryBook = useCallback(async (id: string) => {
    setOpeningId(id);
    setError(null);
    const started = Date.now();
    try {
      const stored = await getLibraryBytes(id);
      if (!stored) throw new Error(copy.openFailed);
      const parsed = await parseBook(stored.record.fileName, stored.bytes.slice(0));
      const remain = 650 - (Date.now() - started);
      if (remain > 0) await new Promise((resolve) => window.setTimeout(resolve, remain));
      openBook(parsed, id);
    } catch (cause) {
      holdPersist.current = false;
      setError(cause instanceof Error ? cause.message : copy.openFailed);
    } finally {
      setOpeningId(null);
    }
  }, [copy.openFailed, openBook]);

  const addFiles = useCallback(async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(copy.reading);
    setError(null);
    try {
      const bytes = await file.arrayBuffer();
      const parsed = await parseBook(file.name, bytes.slice(0));
      const id = `user:${file.name}:${file.size}:${Date.now()}`;
      await saveLibraryBook(recordFromBook(id, file.name, parsed, false), bytes);
      await refreshLibrary();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.openFailed);
    } finally {
      setBusy(null);
    }
  }, [copy.openFailed, copy.reading, refreshLibrary]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body || !book) return;
    const apply = () => {
      const next = pageBox(body, fullPage);
      setBox((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(body);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, [book, scale, fullPage]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const measure = measureRef.current;
    if (!book || !body || !measure || box.h < 80 || box.w < 80) return;
    const saved = loadPersist();
    const anchor = anchorRef.current
      ?? pagesRef.current[indexRef.current]?.lines[0]?.id
      ?? (saved?.key === bookKey ? saved.lineId : null);
    const lines = splitLines(book.blocks);
    measure.replaceChildren();
    measure.style.width = `${box.w}px`;
    const margin = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.7;
    const measureLine = (line: Line) => {
      const el = document.createElement("p");
      el.className = `ln kind-${line.kind}${line.continued ? " is-continued" : ""}`;
      el.textContent = line.text;
      measure.appendChild(el);
      const height = el.offsetHeight + (line.continued ? margin * 0.35 : margin);
      measure.removeChild(el);
      return height;
    };
    if (lines[0] && measureLine(lines[0]) < 8) return;
    const packed = fillPages(lines, box.h, measureLine);
    setPages(packed);
    const startText = startTextRef.current
      ?? pagesRef.current[indexRef.current]?.lines[0]?.text
      ?? (saved?.key === bookKey ? saved.startText : null);
    const startAt = findPageForAnchor(packed, anchor, startText);
    if (startAt >= 0) setIndex(startAt);
    else if (!restored.current && saved && saved.key === bookKey) {
      setIndex(Math.min(saved.index, Math.max(0, packed.length - 1)));
    }
    restored.current = true;
    holdPersist.current = false;
    const landed = packed[startAt >= 0 ? startAt : indexRef.current];
    anchorRef.current = landed?.lines[0]?.id ?? anchor;
    if (!startTextRef.current) startTextRef.current = landed?.lines[0]?.text ?? startText;
  }, [book, bookKey, box.w, box.h, scale]);

  const pageSalt = useCallback((pageIndex: number) => (salt + (bumps[pageIndex] ?? 0) * 10007) >>> 0, [bumps, salt]);
  const sceneKey = useCallback((pageIndex: number) => `${pageSalt(pageIndex)}:${pageIndex}`, [pageSalt]);

  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;

  useEffect(() => {
    if (!pages.length) return;
    const groups = new Map<number, number[]>();
    for (let i = index; i <= Math.min(pages.length - 1, index + LOOKAHEAD); i++) {
      const groupSalt = pageSalt(i);
      if (scenesRef.current.has(`${groupSalt}:${i}`)) continue;
      groups.set(groupSalt, [...(groups.get(groupSalt) ?? []), i]);
    }
    if (!groups.size) return;
    let cancel = false;
    const batch = style ? null : openingBatch(pages);
    void (async () => {
      const results = await Promise.all([...groups.entries()].map(async ([groupSalt, indexes]) => ({
        groupSalt,
        response: await direct({
          salt: groupSalt,
          style,
          batch,
          pages: indexes.map((pageIndex) => ({ index: pageIndex, text: pages[pageIndex].text })),
        }),
      })));
      if (cancel) return;
      setStyle((current) => current ?? results[0]?.response.style ?? null);
      setScenes((current) => {
        const next = new Map(current);
        for (const { groupSalt, response } of results) {
          for (const directed of response.scenes) next.set(`${groupSalt}:${directed.pageIndex}`, directed);
        }
        if (next.size > 48) {
          const extra = [...next.keys()].slice(0, next.size - 48);
          for (const key of extra) next.delete(key);
        }
        return next;
      });
    })();
    return () => {
      cancel = true;
    };
  }, [pages, index, style, pageSalt]);

  const go = (next: number) => {
    anchorRef.current = pages[next]?.lines[0]?.id ?? null;
    startTextRef.current = pages[next]?.lines[0]?.text ?? null;
    setIndex(next);
    setSceneOpen(false);
    setTurn((value) => value + 1);
  };

  const leaveReading = () => {
    const saved = loadPersist();
    if (saved) savePersist({ ...saved, reading: false, fullPage: false });
    holdPersist.current = true;
    startTextRef.current = null;
    setSettingsOpen(false);
    setFullPage(false);
    setSceneOpen(false);
    setBook(null);
    setBookKey("");
    if (document.fullscreenElement) void document.exitFullscreen();
  };

  const toggleFullPage = () => {
    setFullPage((value) => {
      const next = !value;
      if (next) void document.documentElement.requestFullscreen?.().catch(() => undefined);
      else if (document.fullscreenElement) void document.exitFullscreen();
      return next;
    });
  };

  useEffect(() => {
    if (!book) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(Math.min(pages.length - 1, index + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(Math.max(0, index - 1));
      } else if (event.key === "Escape") {
        if (tocOpen) {
          event.preventDefault();
          setTocOpen(false);
        } else if (sceneOpen) {
          event.preventDefault();
          setSceneOpen(false);
        } else if (fullPage) {
          event.preventDefault();
          setFullPage(false);
          if (document.fullscreenElement) void document.exitFullscreen();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [book, pages.length, index, tocOpen, fullPage, sceneOpen]);

  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setFullPage(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const page = pages[index] ?? null;
  const scene = page ? scenes.get(sceneKey(index)) ?? null : null;
  const toc = useMemo(() => tableOfContents(pages), [pages]);
  const visible = useMemo(() => library.filter((item) => matchesQuery(item, query)), [library, query]);
  const canShowScene = Boolean(scene?.setpiece && style);

  const setTheme = (theme: ThemeName) => setPrefs((current) => ({ ...current, theme }));
  const setLang = (lang: LangCode) => setPrefs((current) => ({ ...current, lang }));
  const cycleScale = () => setPrefs((current) => {
    const at = SCALES.indexOf(current.scale);
    return { ...current, scale: SCALES[(at + 1) % SCALES.length] ?? 1 };
  });

  return (
    <div
      className={`app${book ? " is-reading" : " is-library"}${fullPage && book ? " is-fullpage" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setHot(true); }}
      onDragLeave={() => setHot(false)}
      onDrop={(event) => { event.preventDefault(); setHot(false); void addFiles(event.dataTransfer.files); }}
    >
      {book ? <Stage scene={scene} style={style} /> : null}
      <header className="site-header">
        <button type="button" className="logo-lockup" onClick={leaveReading}>
          <img src="/favicon.svg" alt="" />
          <span>{copy.app}</span>
        </button>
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
      <input ref={fileRef} hidden type="file" accept=".fb2,.epub,.txt,.text,.pdf,.zip,application/epub+zip,text/plain" onChange={(event) => void addFiles(event.target.files)} />
      {book ? (
        <div className="shell">
          <div className="reader-bar">
            <div className="controls">
              <button
                type="button"
                className="icon-btn ai-btn"
                data-testid="scene-toggle"
                onClick={() => setSceneOpen((value) => !value)}
                disabled={!canShowScene}
                aria-pressed={sceneOpen}
                aria-label={sceneOpen ? copy.hideScene : copy.showScene}
                title={sceneOpen ? copy.hideScene : copy.showScene}
              >
                <AiIcon />
              </button>
              <button
                type="button"
                className="icon-btn"
                data-testid="chapters"
                onClick={() => setTocOpen((value) => !value)}
                aria-pressed={tocOpen}
                aria-label={tocOpen ? copy.closeChapters : copy.chapters}
                title={tocOpen ? copy.closeChapters : copy.chapters}
              >
                <ChaptersIcon />
              </button>
              <button
                type="button"
                className="icon-btn"
                data-testid="full-page"
                onClick={toggleFullPage}
                aria-pressed={fullPage}
                aria-label={fullPage ? copy.regularMode : copy.fullPage}
                title={fullPage ? copy.regularMode : copy.fullPage}
              >
                {fullPage ? <CompressIcon /> : <ExpandIcon />}
              </button>
            </div>
          </div>
          <div className="spread">
            <article className="page-card" data-testid="page-card">
              <div className="page-kicker">{page?.chapter ?? book.author}</div>
              <div className={`page-body${sceneOpen && canShowScene ? " is-scene" : ""}`} ref={bodyRef} data-testid="page-text">
                <div className="page-turn" key={`${bookKey}:${index}:${turn}`}>
                  {page ? page.lines.map((line) => (
                    <p key={line.id} className={`ln kind-${line.kind}${line.continued ? " is-continued" : ""}`} data-testid="line">
                      {line.text}
                    </p>
                  )) : <p>{copy.layingOut}</p>}
                </div>
                {sceneOpen && scene?.setpiece && style ? (
                  <Cinema
                    key={`${scene.pageIndex}:${scene.seed}`}
                    scene={scene}
                    style={style}
                    battleLabel={copy.battle}
                    dialogueLabel={copy.dialogue}
                  />
                ) : null}
              </div>
              <div className="page-foot">{pages.length ? `${index + 1} ${copy.of} ${pages.length}` : "—"}</div>
            </article>
          </div>
          <div className="page-body measure" ref={measureRef} aria-hidden />
          <footer className="bottombar">
            <div className="pager">
              <button type="button" className="icon-btn" data-testid="prev" onClick={() => go(Math.max(0, index - 1))} disabled={index <= 0} aria-label={copy.back} title={copy.back}>
                <PrevIcon />
              </button>
              <input
                aria-label={copy.page}
                type="range"
                min={0}
                max={Math.max(0, pages.length - 1)}
                value={Math.min(index, Math.max(0, pages.length - 1))}
                onChange={(event) => go(Number(event.target.value))}
              />
              <button type="button" className="icon-btn" data-testid="next" onClick={() => go(Math.min(pages.length - 1, index + 1))} disabled={!pages.length || index >= pages.length - 1} aria-label={copy.next} title={copy.next}>
                <NextIcon />
              </button>
            </div>
          </footer>
          {tocOpen ? (
            <>
              <button type="button" className="toc-back" aria-label={copy.closeChapters} onClick={() => setTocOpen(false)} />
              <nav className="toc">
                <h2>{copy.chapters}</h2>
                {toc.map((item) => (
                  <button
                    type="button"
                    key={`${item.part ?? ""}-${item.title}-${item.pageIndex}`}
                    className={item.title === item.part || item.part == null && /^(part|часть)\b/i.test(item.title) ? "part" : ""}
                    onClick={() => { go(item.pageIndex); setTocOpen(false); }}
                  >
                    {item.part && item.title !== item.part ? `${item.part}. ${item.title}` : item.title}
                  </button>
                ))}
              </nav>
            </>
          ) : null}
        </div>
      ) : (
        <Library
          books={visible}
          query={query}
          hot={hot}
          busy={busy}
          openingId={openingId}
          error={error}
          copy={copy}
          onQuery={setQuery}
          onOpen={(id) => void openLibraryBook(id)}
          onRemove={(id) => void removeLibraryBook(id).then(refreshLibrary)}
          onChoose={() => fileRef.current?.click()}
        />
      )}
    </div>
  );
}
