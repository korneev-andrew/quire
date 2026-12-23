import { parseBook } from "./parse";
import type { Book } from "./types";

export type LibraryRecord = {
  id: string;
  title: string;
  author: string;
  year: string;
  lang: string;
  cover: string;
  fileName: string;
  addedAt: number;
  builtin: boolean;
};

type StoredBook = LibraryRecord & { bytes: ArrayBuffer };

const DB = "quire-library";
const STORE = "books";

export const STARTER_BOOKS: { id: string; fileName: string; url: string }[] = [
  { id: "starter:alice", fileName: "alices-adventures-in-wonderland-lewis-carroll.epub", url: "/__cursor/assets/alices-adventures-in-wonderland-lewis-carroll.epub" },
  { id: "starter:crusoe", fileName: "the-life-and-adventures-of-robinson-crusoe-daniel-defoe.epub", url: "/__cursor/assets/the-life-and-adventures-of-robinson-crusoe-daniel-defoe.epub" },
  { id: "starter:war-of-the-worlds", fileName: "the-war-of-the-worlds-h-g-wells.epub", url: "/__cursor/assets/the-war-of-the-worlds-h-g-wells.epub" },
];

const STARTER_REV = "downloads-2026-12-22";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the library"));
  });
}

function readAll(db: IDBDatabase): Promise<StoredBook[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve((request.result as StoredBook[]) ?? []);
    request.onerror = () => reject(request.error ?? new Error("Could not read the library"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Library write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("Library write aborted"));
  });
}

export async function listLibrary(): Promise<LibraryRecord[]> {
  const db = await openDb();
  const rows = await readAll(db);
  db.close();
  return rows
    .map(({ bytes: _bytes, ...record }) => record)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getLibraryBytes(id: string): Promise<{ record: LibraryRecord; bytes: ArrayBuffer } | null> {
  const db = await openDb();
  const row = await new Promise<StoredBook | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result as StoredBook | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read that book"));
  });
  db.close();
  if (!row) return null;
  const { bytes, ...record } = row;
  return { record, bytes };
}

export async function saveLibraryBook(record: LibraryRecord, bytes: ArrayBuffer): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({ ...record, bytes });
  await txDone(tx);
  db.close();
}

export async function removeLibraryBook(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
  db.close();
}

export function recordFromBook(id: string, fileName: string, book: Book, builtin: boolean): LibraryRecord {
  return {
    id,
    title: book.title,
    author: book.author,
    year: book.year,
    lang: book.lang,
    cover: book.cover ?? "",
    fileName,
    addedAt: Date.now(),
    builtin,
  };
}

async function seedStarter(starter: { id: string; fileName: string; url: string }): Promise<void> {
  const response = await fetch(starter.url);
  if (!response.ok) return;
  const bytes = await response.arrayBuffer();
  const book = await parseBook(starter.fileName, bytes.slice(0));
  await saveLibraryBook(recordFromBook(starter.id, starter.fileName, book, true), bytes);
}

export async function ensureStarterLibrary(): Promise<LibraryRecord[]> {
  const existing = await listLibrary();
  const rev = localStorage.getItem("quire:starters");
  if (rev !== STARTER_REV) {
    for (const item of existing) {
      if (item.builtin) await removeLibraryBook(item.id);
    }
    for (const starter of STARTER_BOOKS) await seedStarter(starter);
    localStorage.setItem("quire:starters", STARTER_REV);
    localStorage.setItem("quire:seeded", "1");
    return listLibrary();
  }
  if (existing.length || localStorage.getItem("quire:seeded") === "1") return existing;
  for (const starter of STARTER_BOOKS) await seedStarter(starter);
  localStorage.setItem("quire:seeded", "1");
  return listLibrary();
}

export function matchesQuery(record: LibraryRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return record.title.toLowerCase().includes(q) || record.author.toLowerCase().includes(q);
}
