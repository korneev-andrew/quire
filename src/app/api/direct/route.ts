import { directWindow } from "@/lib/direct";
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

export async function POST(request: Request) {
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: "bad-body" }, { status: 400 });
  }
  if (raw.length > 80_000) {
    return Response.json({ error: "too-large" }, { status: 413 });
  }
  let body: Partial<DirectRequest>;
  try {
    body = JSON.parse(raw) as Partial<DirectRequest>;
  } catch {
    return Response.json({ error: "bad-json" }, { status: 400 });
  }
  const pagesIn = Array.isArray(body.pages) ? body.pages : [];
  if (!pagesIn.length || pagesIn.length > MAX_PAGES) {
    return Response.json({ error: "pages" }, { status: 400 });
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
  };
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (key) {
    try {
      const directed = await directWithModel(input, key);
      return Response.json(directed, { headers: { "cache-control": "no-store" } });
    } catch (error) {
      console.error("direct openai failed", error instanceof Error ? error.message : "error");
    }
  }
  const local = directWindow(input);
  return Response.json(local, { headers: { "cache-control": "no-store" } });
}
