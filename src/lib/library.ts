import { parseBook } from "./parse";
import type { Book } from "./types";
import { localUserId } from "./user";

export type LibraryRecord = {
  id: string;
  userId: string;
  catalogKey: string | null;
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
const NEXT_ID_KEY = "quire:next-book-id";

const STARTER_BOOKS: { id: string; catalogKey: string; fileName: string; url: string }[] = [
  {
    id: "1",
    catalogKey: "alice",
    fileName: "alices-adventures-in-wonderland-lewis-carroll.epub",
    url: "/starter-books/alices-adventures-in-wonderland-lewis-carroll.epub",
  },
  {
    id: "2",
    catalogKey: "crusoe",
    fileName: "the-life-and-adventures-of-robinson-crusoe-daniel-defoe.epub",
    url: "/starter-books/the-life-and-adventures-of-robinson-crusoe-daniel-defoe.epub",
  },
  {
    id: "3",
    catalogKey: "war-of-the-worlds",
    fileName: "the-war-of-the-worlds-h-g-wells.epub",
    url: "/starter-books/the-war-of-the-worlds-h-g-wells.epub",
  },
];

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

function isShelfId(id: string): boolean {
  return /^[1-9]\d*$/.test(id);
}

function asRecord(row: StoredBook): LibraryRecord {
  const { bytes: _bytes, ...record } = row;
  return record;
}

function readNextId(): number {
  const raw = Number(localStorage.getItem(NEXT_ID_KEY));
  return Number.isFinite(raw) && raw >= 4 ? Math.floor(raw) : 4;
}

function writeNextId(value: number): void {
  localStorage.setItem(NEXT_ID_KEY, String(Math.max(4, Math.floor(value))));
}

function rememberNextId(rows: { id: string }[]): void {
  const max = rows.reduce((current, row) => {
    const id = Number(row.id);
    return Number.isFinite(id) ? Math.max(current, id) : current;
  }, 3);
  writeNextId(Math.max(readNextId(), max + 1));
}

export async function listLibrary(): Promise<LibraryRecord[]> {
  const userId = localUserId();
  const db = await openDb();
  const rows = await readAll(db);
  db.close();
  return rows
    .filter((row) => row.userId === userId)
    .map(asRecord)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getLibraryBytes(id: string): Promise<{ record: LibraryRecord; bytes: ArrayBuffer } | null> {
  if (!isShelfId(id)) return null;
  const userId = localUserId();
  const db = await openDb();
  const row = await new Promise<StoredBook | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result as StoredBook | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read that book"));
  });
  db.close();
  if (!row || row.userId !== userId) return null;
  const { bytes, ...record } = row;
  return { record, bytes };
}

async function saveLibraryBook(record: LibraryRecord, bytes: ArrayBuffer): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({ ...record, bytes });
  await txDone(tx);
  db.close();
}

export async function removeLibraryBook(id: string): Promise<void> {
  const stored = await getLibraryBytes(id);
  if (!stored) return;
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
  db.close();
}

function recordFromBook(
  id: string,
  fileName: string,
  book: Book,
  builtin: boolean,
  catalogKey: string | null = null,
): LibraryRecord {
  return {
    id,
    userId: localUserId(),
    catalogKey,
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

async function seedStarter(starter: (typeof STARTER_BOOKS)[number]): Promise<void> {
  const response = await fetch(starter.url);
  if (!response.ok) return;
  const bytes = await response.arrayBuffer();
  const book = await parseBook(starter.fileName, bytes.slice(0));
  await saveLibraryBook(recordFromBook(starter.id, starter.fileName, book, true, starter.catalogKey), bytes);
}

export async function addLibraryBook(fileName: string, book: Book, bytes: ArrayBuffer): Promise<LibraryRecord> {
  await ensureStarterLibrary();
  const id = String(readNextId());
  writeNextId(Number(id) + 1);
  const record = recordFromBook(id, fileName, book, false, null);
  await saveLibraryBook(record, bytes);
  return record;
}

export async function ensureStarterLibrary(): Promise<LibraryRecord[]> {
  const existing = await listLibrary();
  if (existing.length || localStorage.getItem("quire:seeded") === "1") {
    rememberNextId(existing);
    return existing;
  }
  for (const starter of STARTER_BOOKS) await seedStarter(starter);
  localStorage.setItem("quire:seeded", "1");
  rememberNextId(await listLibrary());
  return listLibrary();
}

export function matchesQuery(record: LibraryRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return record.title.toLowerCase().includes(q) || record.author.toLowerCase().includes(q);
}
