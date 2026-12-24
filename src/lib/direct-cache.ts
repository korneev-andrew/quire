import { createHash } from "node:crypto";
import { PROMPT_VERSION } from "./direction";
import type { DirectOk, DirectRequest } from "./types";

const MAX_ENTRIES = 24;

type CacheRow = {
  key: string;
  value: DirectOk;
  savedAt: number;
};

const rows = new Map<string, CacheRow>();
const inflight = new Map<string, Promise<DirectOk>>();

export function serverDirectionKey(input: DirectRequest): string {
  const canonical = JSON.stringify({
    v: PROMPT_VERSION,
    kind: input.kind,
    lang: input.lang,
    author: input.author,
    title: input.title,
    chapter: input.chapter,
    chapterText: input.chapterText,
    pageText: input.pageText,
    salt: input.salt,
    style: input.style,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function readServerDirection(key: string): DirectOk | null {
  return rows.get(key)?.value ?? null;
}

export function writeServerDirection(key: string, value: DirectOk): void {
  rows.set(key, { key, value, savedAt: Date.now() });
  if (rows.size <= MAX_ENTRIES) return;
  const extra = [...rows.values()].sort((a, b) => a.savedAt - b.savedAt).slice(0, rows.size - MAX_ENTRIES);
  for (const row of extra) rows.delete(row.key);
}

export function serverDirectionInflight(key: string): Promise<DirectOk> | undefined {
  return inflight.get(key);
}

export function trackServerDirection(key: string, job: Promise<DirectOk>): Promise<DirectOk> {
  inflight.set(key, job);
  return job.finally(() => {
    if (inflight.get(key) === job) inflight.delete(key);
  });
}
