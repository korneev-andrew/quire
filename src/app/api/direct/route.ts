import { directWithModel } from "@/lib/openai-direct";
import type { DirectRequest, StyleGuide } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PAGES = 4;
const MAX_BATCH = 8;
const MAX_CHARS = 4500;

function clip(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_CHARS) : "";
}

function apiKey(): string {
  return process.env.OPENAI_API_KEY?.trim() ?? "";
}

export async function GET() {
  return Response.json({ available: Boolean(apiKey()) }, { headers: { "cache-control": "no-store" } });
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
  const pagesIn = Array.isArray(body.pages) ? body.pages : [];
  const cinema = Boolean(body.cinema);
  const maxPages = cinema ? 1 : MAX_PAGES;
  if (!pagesIn.length || pagesIn.length > maxPages) {
    return Response.json({ ok: false, reason: "failed" }, { status: 400 });
  }
  const batchIn = Array.isArray(body.batch) ? body.batch.slice(0, MAX_BATCH) : null;
  const input: DirectRequest = {
    salt: typeof body.salt === "number" && Number.isFinite(body.salt) ? body.salt >>> 0 : 1,
    style: body.style && typeof body.style === "object" ? (body.style as StyleGuide) : null,
    batch: batchIn ? batchIn.map((item) => clip(item)) : null,
    pages: pagesIn.map((page, index) => ({
      index: page && typeof page.index === "number" ? page.index : index,
      text: clip(page && typeof page === "object" ? page.text : ""),
    })),
    cinema,
  };
  const key = apiKey();
  if (!key) {
    return Response.json({ ok: false, reason: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  try {
    const directed = await directWithModel(input, key);
    return Response.json({ ok: true, ...directed }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("direct openai failed", error instanceof Error ? error.message : "error");
    return Response.json({ ok: false, reason: "failed" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
