import { sanitizeArt, sanitizeCinema } from "./markup";
import type { DirectRequest, Scene, StyleGuide } from "./types";

const MODEL = "gpt-4.1-nano";

function readStyle(raw: unknown, fallback: StyleGuide | null): StyleGuide {
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const motifs = Array.isArray(row.motifs)
    ? row.motifs.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 6)
    : fallback?.motifs ?? [];
  return {
    summary: typeof row.summary === "string" && row.summary.trim()
      ? row.summary.trim().slice(0, 160)
      : fallback?.summary ?? "Illustrated pages that follow the book.",
    palette: typeof row.palette === "string" && row.palette.trim()
      ? row.palette.trim().slice(0, 120)
      : fallback?.palette ?? "warm paper, ink, and muted gold",
    motifs: motifs.length ? motifs : fallback?.motifs ?? ["story"],
  };
}

function clipCaption(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 140) : fallback;
}

async function complete(apiKey: string, system: string, user: string, maxTokens: number): Promise<unknown> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.8,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) throw new Error(`openai ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content ?? "";
  return JSON.parse(content) as unknown;
}

export async function directWithModel(input: DirectRequest, apiKey: string): Promise<{ style: StyleGuide; scenes: Scene[] }> {
  const wantCinema = Boolean(input.cinema);
  const needStyle = !input.style;
  const payload = {
    salt: input.salt,
    style: input.style,
    batch: needStyle ? (input.batch ?? []).map((item) => item.slice(0, 1600)).slice(0, 8) : null,
    pages: input.pages.slice(0, wantCinema ? 1 : 4).map((page) => ({
      index: page.index,
      text: page.text.slice(0, 3500),
    })),
  };
  const parsed = await complete(
    apiKey,
    [
      "You illustrate a reading app. The UI is English. The book text may be in any language.",
      "You never receive the whole book: only a short opening batch and a few pages.",
      "Art must be pleasant, complementary, and restrained. Match the book in front of you. No gore.",
      "Return JSON only.",
      "Do not use a fixed cast of stock figures. Draw the actual people, creatures, places, and objects named on the page.",
      "Do not include scripts, event handlers, foreignObject, external images, or links.",
      wantCinema
        ? "Build a looping cinema scene for the page: a short animated illustration of the dialogue, action, or mood of that page."
        : "Build a still illustrated background for each page.",
      "style is null when a style is already provided. Otherwise style is { summary, palette, motifs }.",
      "summary is one English sentence of art direction. palette is a short colour note. motifs is 2 to 6 short nouns.",
      wantCinema
        ? "scenes is [{ pageIndex, caption, cinema }]. cinema is HTML or SVG with CSS animation, about 12 to 18 seconds, looping."
        : "scenes is [{ pageIndex, caption, art }]. art is one complete SVG with viewBox=\"0 0 1600 900\" and preserveAspectRatio=\"xMidYMid slice\".",
      "caption is a short English phrase under 90 characters.",
      "Keep markup compact. Prefer shapes, silhouettes, light, and setting over tiny detail.",
      "salt may change composition. Do not repeat one picture for every page.",
      "One scene per input page, with the same pageIndex.",
    ].join(" "),
    JSON.stringify(payload),
    wantCinema ? 5000 : 8000,
  );
  if (!parsed || typeof parsed !== "object") throw new Error("openai json");
  const body = parsed as { style?: unknown; scenes?: unknown[] };
  const style = readStyle(needStyle ? body.style : input.style, input.style);
  const byIndex = new Map<number, Record<string, unknown>>();
  if (Array.isArray(body.scenes)) {
    for (const scene of body.scenes) {
      if (scene && typeof scene === "object" && typeof (scene as { pageIndex?: unknown }).pageIndex === "number") {
        byIndex.set((scene as { pageIndex: number }).pageIndex, scene as Record<string, unknown>);
      }
    }
  }
  const scenes: Scene[] = [];
  for (const page of payload.pages) {
    const raw = byIndex.get(page.index);
    if (!raw) continue;
    const caption = clipCaption(raw.caption, "From this page");
    if (wantCinema) {
      const cinema = sanitizeCinema(raw.cinema);
      if (!cinema) continue;
      scenes.push({ pageIndex: page.index, caption, art: "", cinema });
    } else {
      const art = sanitizeArt(raw.art);
      if (!art) continue;
      scenes.push({ pageIndex: page.index, caption, art, cinema: "" });
    }
  }
  if (!scenes.length) throw new Error("openai empty");
  return { style, scenes };
}
