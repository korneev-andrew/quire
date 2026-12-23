"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import {
  addLibraryBook,
  ensureStarterLibrary,
  listLibrary,
  matchesQuery,
  removeLibraryBook,
  type LibraryRecord,
} from "@/lib/library";
import { parseBook } from "@/lib/parse";
import { loadAllProgress, removeBookProgress, type BookProgress } from "@/lib/progress";
import { bookPath } from "@/lib/routes";
import { Header } from "./Header";
import { Library } from "./Library";
import { usePrefs } from "./PrefsProvider";

export function Landing() {
  const router = useRouter();
  const { prefs, ready: prefsReady } = usePrefs();
  const copy = t(prefs.lang);
  const [ready, setReady] = useState(false);
  const [library, setLibrary] = useState<LibraryRecord[]>([]);
  const [progress, setProgress] = useState<Record<string, BookProgress>>({});
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hot, setHot] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refreshLibrary = useCallback(async () => {
    setLibrary(await listLibrary());
  }, []);

  useEffect(() => {
    document.title = copy.app;
  }, [copy.app]);

  useEffect(() => {
    void (async () => {
      try {
        setLibrary(await ensureStarterLibrary());
        setProgress(loadAllProgress());
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : copy.openFailed);
      } finally {
        setBusy(null);
        setReady(true);
      }
    })();
  }, [copy.openFailed]);

  const openLibraryBook = useCallback(async (id: string) => {
    setOpeningId(id);
    setError(null);
    const started = Date.now();
    try {
      const remain = 650 - (Date.now() - started);
      if (remain > 0) await new Promise((resolve) => window.setTimeout(resolve, remain));
      router.push(bookPath(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.openFailed);
      setOpeningId(null);
    }
  }, [copy.openFailed, router]);

  const addFiles = useCallback(async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(copy.reading);
    setError(null);
    try {
      const bytes = await file.arrayBuffer();
      const parsed = await parseBook(file.name, bytes.slice(0));
      await addLibraryBook(file.name, parsed, bytes);
      await refreshLibrary();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.openFailed);
    } finally {
      setBusy(null);
    }
  }, [copy.openFailed, copy.reading, refreshLibrary]);

  const visible = useMemo(() => library.filter((item) => matchesQuery(item, query)), [library, query]);

  if (!prefsReady || !ready) {
    return <div className="app is-library is-booting" aria-busy="true" />;
  }

  return (
    <div
      className="app is-library"
      onDragOver={(event) => { event.preventDefault(); setHot(true); }}
      onDragLeave={() => setHot(false)}
      onDrop={(event) => { event.preventDefault(); setHot(false); void addFiles(event.dataTransfer.files); }}
    >
      <Header />
      <input ref={fileRef} hidden type="file" accept=".fb2,.epub,.txt,.text,.pdf,.zip,application/epub+zip,text/plain" onChange={(event) => void addFiles(event.target.files)} />
      <Library
        books={visible}
        progress={progress}
        query={query}
        hot={hot}
        busy={busy}
        openingId={openingId}
        error={error}
        copy={copy}
        onQuery={setQuery}
        onOpen={(id) => void openLibraryBook(id)}
        onRemove={(id) => void removeLibraryBook(id).then(() => {
          removeBookProgress(id);
          setProgress(loadAllProgress());
          return refreshLibrary();
        })}
        onChoose={() => fileRef.current?.click()}
      />
    </div>
  );
}
