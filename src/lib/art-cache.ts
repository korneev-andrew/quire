import { PROMPT_VERSION } from "./direction";
import type { DirectKind, DirectOk, DirectRequest, Scene, StyleGuide } from "./types";

const DB = "quire-direction";
const STORE = "entries";
const MAX_ENTRIES = 48;

export type CachedDirection = {
  key: string;
  kind: DirectKind;
  style: StyleGuide | null;
  caption: string;
  art: string;
  cinema: string;
  pageIndex: number;
  savedAt: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the illustration cache"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Illustration cache write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("Illustration cache write aborted"));
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((item) => item.toString(16).padStart(2, "0")).join("");
}

export async function directionCacheKey(input: {
  kind: DirectKind;
  lang: string;
  author: string;
  title: string;
  chapter: string;
  chapterText: string;
  pageText: string;
  salt: number;
}): Promise<string> {
  return sha256(JSON.stringify({
    v: PROMPT_VERSION,
    kind: input.kind,
    lang: input.lang,
    author: input.author,
    title: input.title,
    chapter: input.chapter,
    chapterText: input.chapter,
    pageText: input.pageText,
    salt: input.salt,
  }));
}

export async function readDirectionCache(key: string): Promise<CachedDirection | null> {
  try {
    const db = await openDb();
    const row = await new Promise<CachedDirection | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result as CachedDirection | undefined);
      request.onerror = () => reject(request.error ?? new Error("Could not read the illustration cache"));
    });
    db.close();
    if (!row || row.key !== key) return null;
    if (!row.cinema) return null;
    return row;
  } catch {
    return null;
  }
}

export async function writeDirectionCache(entry: CachedDirection): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(entry);
    await txDone(tx);
    const rows = await new Promise<CachedDirection[]>((resolve, reject) => {
      const read = db.transaction(STORE, "readonly");
      const request = read.objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result as CachedDirection[]) ?? []);
      request.onerror = () => reject(request.error ?? new Error("Could not trim the illustration cache"));
    });
    if (rows.length > MAX_ENTRIES) {
      const extra = rows.sort((a, b) => a.savedAt - b.savedAt).slice(0, rows.length - MAX_ENTRIES);
      const trim = db.transaction(STORE, "readwrite");
      for (const row of extra) trim.objectStore(STORE).delete(row.key);
      await txDone(trim);
    }
    db.close();
  } catch {
    /* Cache is optional. A failed write still leaves the live illustration. */
  }
}

export function cachedToOk(entry: CachedDirection, fallbackStyle: StyleGuide | null): DirectOk {
  const scene: Scene = {
    pageIndex: entry.pageIndex,
    caption: entry.caption,
    art: entry.art,
    cinema: entry.cinema,
  };
  return {
    ok: true,
    style: entry.style ?? fallbackStyle ?? {
      summary: "Vincent van Gogh post-impressionist oil: thick directional impasto on landscape, figures, clothing, rooms, and light.",
      palette: "chrome yellow, cobalt, ultramarine, viridian, ochre, and burnt sienna",
      motifs: ["impasto", "directional brushstrokes", "expressive light"],
    },
    scenes: [scene],
  };
}

export function requestToCacheEntry(
  key: string,
  body: DirectRequest,
  response: DirectOk,
): CachedDirection | null {
  const scene = response.scenes.find((item) => item.pageIndex === body.pageIndex) ?? response.scenes[0];
  if (!scene?.cinema) return null;
  return {
    key,
    kind: body.kind,
    style: response.style,
    caption: scene.caption,
    art: scene.art,
    cinema: scene.cinema,
    pageIndex: body.pageIndex,
    savedAt: Date.now(),
  };
}
