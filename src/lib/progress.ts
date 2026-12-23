export type BookProgress = {
  index: number;
  pageCount: number;
  lineId: string | null;
  startText: string | null;
};

const KEY = "quire:progress";
const LEGACY = "quire:v1";

type ProgressMap = Record<string, BookProgress>;

function asProgress(value: unknown): BookProgress | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<BookProgress>;
  const index = typeof parsed.index === "number" && Number.isFinite(parsed.index) ? Math.max(0, Math.floor(parsed.index)) : 0;
  const pageCount = typeof parsed.pageCount === "number" && Number.isFinite(parsed.pageCount) ? Math.max(0, Math.floor(parsed.pageCount)) : 0;
  return {
    index,
    pageCount,
    lineId: typeof parsed.lineId === "string" ? parsed.lineId : null,
    startText: typeof parsed.startText === "string" ? parsed.startText : null,
  };
}

function readMap(): ProgressMap {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const next: ProgressMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      const progress = asProgress(value);
      if (progress) next[id] = progress;
    }
    return next;
  } catch {
    return {};
  }
}

function writeMap(map: ProgressMap): void {
  localStorage.setItem(KEY, JSON.stringify(map));
}

function migrateLegacy(): void {
  try {
    const raw = localStorage.getItem(LEGACY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { key?: unknown; index?: unknown; lineId?: unknown; startText?: unknown };
    if (typeof parsed.key === "string" && parsed.key) {
      const map = readMap();
      if (!map[parsed.key]) {
        map[parsed.key] = asProgress({
          index: parsed.index,
          pageCount: 0,
          lineId: parsed.lineId,
          startText: parsed.startText,
        }) ?? { index: 0, pageCount: 0, lineId: null, startText: null };
        writeMap(map);
      }
    }
    localStorage.removeItem(LEGACY);
  } catch {
    localStorage.removeItem(LEGACY);
  }
}

export function loadAllProgress(): ProgressMap {
  migrateLegacy();
  return readMap();
}

export function loadBookProgress(id: string): BookProgress | null {
  return loadAllProgress()[id] ?? null;
}

export function saveBookProgress(id: string, progress: BookProgress): void {
  const map = loadAllProgress();
  map[id] = {
    index: Math.max(0, Math.floor(progress.index)),
    pageCount: Math.max(0, Math.floor(progress.pageCount)),
    lineId: progress.lineId,
    startText: progress.startText,
  };
  writeMap(map);
}

export function removeBookProgress(id: string): void {
  const map = loadAllProgress();
  if (!(id in map)) return;
  delete map[id];
  writeMap(map);
}

export function progressRatio(progress: BookProgress | undefined): number {
  if (!progress || progress.pageCount <= 0) return 0;
  return Math.min(1, Math.max(0, (progress.index + 1) / progress.pageCount));
}
