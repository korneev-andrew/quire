import {
  readServerDirection,
  serverDirectionInflight,
  serverDirectionKey,
  trackServerDirection,
  writeServerDirection,
} from "@/lib/direct-cache";
import { clipText, isLangCode } from "@/lib/direction";
import { directWithModel } from "@/lib/direct-model";
import { llmConfigured } from "@/lib/llm";
import type { DirectKind, DirectRequest, StyleGuide } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function asKind(value: unknown): DirectKind | null {
  return value === "scene" ? value : null;
}

function asStyle(value: unknown): StyleGuide | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StyleGuide>;
  if (typeof row.summary !== "string" || typeof row.palette !== "string" || !Array.isArray(row.motifs)) return null;
  return {
    summary: row.summary,
    palette: row.palette,
    motifs: row.motifs.filter((item): item is string => typeof item === "string"),
  };
}

export async function GET() {
  return Response.json({ available: llmConfigured() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return Response.json({ ok: false, reason: "failed" }, { status: 400 });
  }
  if (raw.length > 80_000) {
    return Response.json({ ok: false, reason: "failed" }, { status: 413 });
  }
  let body: Partial<DirectRequest>;
  try {
    body = JSON.parse(raw) as Partial<DirectRequest>;
  } catch {
    return Response.json({ ok: false, reason: "failed" }, { status: 400 });
  }
  const kind = asKind(body.kind);
  const lang = typeof body.lang === "string" && isLangCode(body.lang) ? body.lang : null;
  const pageText = clipText(body.pageText, 2200);
  const chapterText = clipText(body.chapterText, 1400);
  if (!kind || !lang || (!pageText && !chapterText)) {
    return Response.json({ ok: false, reason: "failed" }, { status: 400 });
  }
  const input: DirectRequest = {
    salt: typeof body.salt === "number" && Number.isFinite(body.salt) ? body.salt >>> 0 : 1,
    kind,
    style: asStyle(body.style),
    lang,
    author: clipText(body.author, 120) || "Unknown",
    title: clipText(body.title, 160) || "Untitled",
    chapter: clipText(body.chapter, 120) || clipText(body.title, 160) || "Untitled",
    chapterText: chapterText || pageText,
    pageText: pageText || chapterText,
    pageIndex: typeof body.pageIndex === "number" && Number.isFinite(body.pageIndex) ? Math.max(0, Math.floor(body.pageIndex)) : 0,
  };
  if (!llmConfigured()) {
    return Response.json({ ok: false, reason: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  const key = serverDirectionKey(input);
  const cached = readServerDirection(key);
  if (cached) {
    return Response.json(cached, { headers: { "cache-control": "no-store" } });
  }
  const pending = serverDirectionInflight(key);
  if (pending) {
    try {
      return Response.json(await pending, { headers: { "cache-control": "no-store" } });
    } catch (error) {
      console.error("direct llm failed", error instanceof Error ? error.stack ?? error.message : "error");
      return Response.json({ ok: false, reason: "failed" }, { status: 502, headers: { "cache-control": "no-store" } });
    }
  }
  const job = trackServerDirection(key, (async () => {
    const directed = await directWithModel(input);
    const ok = { ok: true as const, ...directed };
    writeServerDirection(key, ok);
    return ok;
  })());
  try {
    return Response.json(await job, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("direct llm failed", error instanceof Error ? error.stack ?? error.message : "error");
    return Response.json({ ok: false, reason: "failed" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
