"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { direct, llmAvailable } from "@/lib/direct-client";
import { t } from "@/lib/i18n";
import { ensureStarterLibrary, getLibraryBytes } from "@/lib/library";
import { fillPages, findPageForAnchor, splitLines, tableOfContents } from "@/lib/paginate";
import { parseBook } from "@/lib/parse";
import { loadBookProgress, saveBookProgress } from "@/lib/progress";
import type { Book, Line, Page as BookPage, Scene, StyleGuide } from "@/lib/types";
import { Header } from "./Header";
import { AiIcon, ChaptersIcon, CompressIcon, ExpandIcon, NextIcon, PrevIcon } from "./icons";
import { Page } from "./Page";
import { usePrefs } from "./PrefsProvider";
import { Stage } from "./Stage";

const LOOKAHEAD = 3;

function openingBatch(pages: BookPage[]): string[] {
  const batch: string[] = [];
  for (const page of pages.slice(0, 16)) {
    if (page.text.trim().length > 180) batch.push(page.text.slice(0, 1500));
    if (batch.length >= 6) break;
  }
  if (!batch.length && pages[0]) batch.push(pages[0].text.slice(0, 1500));
  return batch;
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

export function Reader({ bookId }: { bookId: string }) {
  const { prefs, ready: prefsReady } = usePrefs();
  const copy = t(prefs.lang);
  const scale = prefs.scale;
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<BookPage[]>([]);
  const [index, setIndex] = useState(0);
  const [style, setStyle] = useState<StyleGuide | null>(null);
  const [scenes, setScenes] = useState<Map<string, Scene>>(new Map());
  const [bumps, setBumps] = useState<Record<number, number>>({});
  const [salt, setSalt] = useState(1);
  const [tocOpen, setTocOpen] = useState(false);
  const [fullPage, setFullPage] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(false);
  const [llmAllowed, setLlmAllowed] = useState<boolean | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [turn, setTurn] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const holdPersist = useRef(true);
  const indexRef = useRef(0);
  const pagesRef = useRef<BookPage[]>([]);
  const anchorRef = useRef<string | null>(null);
  const startTextRef = useRef<string | null>(null);
  indexRef.current = index;
  pagesRef.current = pages;

  useLayoutEffect(() => {
    const saved = sessionStorage.getItem("quire-salt");
    if (saved) setSalt(Number(saved) || 1);
    else {
      const saltNext = Math.floor(Math.random() * 1_000_000_000);
      sessionStorage.setItem("quire-salt", String(saltNext));
      setSalt(saltNext);
    }
    void llmAvailable().then(setLlmAllowed);
  }, []);

  useEffect(() => {
    restored.current = false;
    holdPersist.current = true;
    setBook(null);
    setPages([]);
    setScenes(new Map());
    setStyle(null);
    setBumps({});
    setTocOpen(false);
    setFullPage(false);
    setSceneOpen(false);
    setError(null);
    anchorRef.current = null;
    startTextRef.current = null;
    setIndex(0);
    let cancel = false;
    void (async () => {
      try {
        await ensureStarterLibrary();
        const saved = loadBookProgress(bookId);
        if (!cancel && saved) {
          anchorRef.current = saved.lineId;
          startTextRef.current = saved.startText;
          setIndex(saved.index);
        }
        const stored = await getLibraryBytes(bookId);
        if (!stored) throw new Error(copy.openFailed);
        const parsed = await parseBook(stored.record.fileName, stored.bytes.slice(0));
        if (!cancel) setBook(parsed);
      } catch (cause) {
        if (!cancel) setError(cause instanceof Error ? cause.message : copy.openFailed);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [bookId, copy.openFailed]);

  useEffect(() => {
    document.title = book ? `${book.title} — ${copy.app}` : copy.app;
  }, [book, copy.app]);

  const persist = useCallback(() => {
    if (!bookId || !pagesRef.current.length) return;
    const currentPages = pagesRef.current;
    const currentIndex = indexRef.current;
    const lineId = currentPages[currentIndex]?.lines[0]?.id ?? anchorRef.current;
    const startText = currentPages[currentIndex]?.lines[0]?.text ?? null;
    saveBookProgress(bookId, {
      index: currentIndex,
      pageCount: currentPages.length,
      lineId: lineId ?? null,
      startText,
    });
  }, [bookId]);

  useEffect(() => {
    if (holdPersist.current) return;
    persist();
  }, [index, pages, persist]);

  useEffect(() => () => {
    persist();
    if (document.fullscreenElement) void document.exitFullscreen();
  }, [persist]);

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
    const saved = loadBookProgress(bookId);
    const anchor = anchorRef.current
      ?? pagesRef.current[indexRef.current]?.lines[0]?.id
      ?? saved?.lineId
      ?? null;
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
      ?? saved?.startText
      ?? null;
    const startAt = findPageForAnchor(packed, anchor, startText);
    if (startAt >= 0) setIndex(startAt);
    else if (!restored.current && saved) {
      setIndex(Math.min(saved.index, Math.max(0, packed.length - 1)));
    }
    restored.current = true;
    holdPersist.current = false;
    const landed = packed[startAt >= 0 ? startAt : indexRef.current];
    anchorRef.current = landed?.lines[0]?.id ?? anchor;
    if (!startTextRef.current) startTextRef.current = landed?.lines[0]?.text ?? startText;
  }, [book, bookId, box.w, box.h, scale]);

  const pageSalt = useCallback((pageIndex: number) => (salt + (bumps[pageIndex] ?? 0) * 10007) >>> 0, [bumps, salt]);
  const sceneKey = useCallback((pageIndex: number) => `${pageSalt(pageIndex)}:${pageIndex}`, [pageSalt]);

  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;

  const failLlm = useCallback(() => {
    setLlmAllowed(false);
    setSceneOpen(false);
    setScenes(new Map());
    setStyle(null);
  }, []);

  useEffect(() => {
    if (!pages.length || llmAllowed !== true) return;
    const groups = new Map<number, number[]>();
    for (let i = index; i <= Math.min(pages.length - 1, index + LOOKAHEAD); i++) {
      const groupSalt = pageSalt(i);
      if (scenesRef.current.get(`${groupSalt}:${i}`)?.art) continue;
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
      if (results.some((item) => !item.response)) {
        failLlm();
        return;
      }
      const currentSalt = pageSalt(index);
      const currentGroup = results.find((item) => item.groupSalt === currentSalt);
      if (currentGroup && !currentGroup.response?.scenes.some((item) => item.pageIndex === index && item.art)) {
        failLlm();
        return;
      }
      setStyle((current) => current ?? results[0]?.response?.style ?? null);
      setScenes((current) => {
        const next = new Map(current);
        for (const { groupSalt, response } of results) {
          if (!response) continue;
          for (const directed of response.scenes) {
            const key = `${groupSalt}:${directed.pageIndex}`;
            const prev = next.get(key);
            next.set(key, { ...directed, cinema: prev?.cinema || directed.cinema });
          }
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
  }, [pages, index, style, pageSalt, llmAllowed, failLlm]);

  const currentArt = scenes.get(sceneKey(index))?.art ?? "";
  const currentCinema = scenes.get(sceneKey(index))?.cinema ?? "";

  useEffect(() => {
    if (!pages.length || llmAllowed !== true || !style) return;
    const key = sceneKey(index);
    if (!currentArt || currentCinema) return;
    let cancel = false;
    void (async () => {
      const response = await direct({
        salt: pageSalt(index),
        style,
        batch: null,
        cinema: true,
        pages: [{ index, text: pages[index].text }],
      });
      if (cancel) return;
      const directed = response?.scenes.find((item) => item.pageIndex === index);
      if (!directed?.cinema) {
        failLlm();
        return;
      }
      setScenes((map) => {
        const next = new Map(map);
        const prev = next.get(key);
        if (!prev) return map;
        next.set(key, { ...prev, caption: directed.caption || prev.caption, cinema: directed.cinema });
        return next;
      });
    })();
    return () => {
      cancel = true;
    };
  }, [pages, index, style, pageSalt, sceneKey, llmAllowed, failLlm, currentArt, currentCinema]);

  const go = useCallback((next: number) => {
    anchorRef.current = pages[next]?.lines[0]?.id ?? null;
    startTextRef.current = pages[next]?.lines[0]?.text ?? null;
    setIndex(next);
    setSceneOpen(false);
    setTurn((value) => value + 1);
  }, [pages]);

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
  }, [book, pages.length, index, tocOpen, fullPage, sceneOpen, go]);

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
  const canShowScene = llmAllowed === true;
  const illustrated = llmAllowed === true && Boolean(scene?.art);

  if (!prefsReady) {
    return <div className="app is-reading is-booting" aria-busy="true" />;
  }

  if (error) {
    return (
      <div className="app is-library">
        <Header />
        <main className="library">
          <p className="error">{error}</p>
          <p><Link href="/">{copy.shelf}</Link></p>
        </main>
      </div>
    );
  }

  if (!book) {
    return <div className="app is-reading is-booting" aria-busy="true" />;
  }

  return (
    <div className={`app is-reading${fullPage ? " is-fullpage" : ""}`}>
      {illustrated && scene?.art ? <Stage art={scene.art} /> : null}
      <Header book={book} />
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
          <Page
            ref={bodyRef}
            bookKey={bookId}
            author={book.author}
            page={page}
            index={index}
            pageCount={pages.length}
            turn={turn}
            sceneOpen={sceneOpen}
            canShowScene={canShowScene}
            scene={scene}
            copy={copy}
          />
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
    </div>
  );
}
