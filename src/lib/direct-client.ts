import {
  cachedToOk,
  directionCacheKey,
  readDirectionCache,
  requestToCacheEntry,
  writeDirectionCache,
} from "./art-cache";
import type { DirectOk, DirectRequest, DirectResponse } from "./types";

const inflight = new Map<string, Promise<DirectOk | null>>();

export async function llmAvailable(): Promise<boolean> {
  try {
    const response = await fetch("/api/direct", { method: "GET" });
    if (!response.ok) return false;
    const data = (await response.json()) as { available?: boolean };
    return Boolean(data.available);
  } catch {
    return false;
  }
}

async function direct(body: DirectRequest): Promise<DirectOk | null> {
  try {
    const response = await fetch("/api/direct", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as DirectResponse;
    if (!response.ok || !data.ok) return null;
    return data;
  } catch {
    return null;
  }
}

export async function directCached(
  body: DirectRequest,
): Promise<DirectOk | null> {
  const key = await directionCacheKey({
    kind: body.kind,
    lang: body.lang,
    author: body.author,
    title: body.title,
    chapter: body.chapter,
    chapterText: body.chapterText,
    pageText: body.pageText,
    salt: body.salt,
  });
  const cached = await readDirectionCache(key);
  if (cached) return cachedToOk(cached, body.style);
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = (async () => {
    const again = await readDirectionCache(key);
    if (again) return cachedToOk(again, body.style);
    const response = await direct(body);
    if (!response) return null;
    const entry = requestToCacheEntry(key, body, response);
    if (entry) await writeDirectionCache(entry);
    return response;
  })();
  inflight.set(key, job);
  try {
    return await job;
  } finally {
    if (inflight.get(key) === job) inflight.delete(key);
  }
}
