import { directWindow, sanitizeScene, sanitizeStyle } from "./direct";
import type { DirectRequest, DirectResponse } from "./types";

const MODEL = "gpt-4.1-nano";

export async function directWithModel(input: DirectRequest, apiKey: string): Promise<DirectResponse> {
  const local = directWindow(input);
  const needStyle = !input.style;
  const payload = {
    salt: input.salt,
    style: input.style,
    batch: needStyle ? (input.batch ?? []).map((item) => item.slice(0, 1600)).slice(0, 8) : null,
    pages: input.pages.slice(0, 4).map((page) => ({ index: page.index, text: page.text.slice(0, 3500) })),
  };
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.8,
      max_tokens: 2200,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You direct living illustrations for a reading app. The UI is English. The book text may be in any language.",
            "You never receive the whole book: only a short opening batch and a few pages.",
            "Art must be pleasant, complementary, and restrained. Match the book in front of you. No gore.",
            "Stage illustrated miniatures: tempera shapes, gold edges.",
            "Return JSON only with keys style and scenes.",
            "style is null when a style is already provided. Otherwise style is { paletteName, motifs, lighting, weatherBias, summary }.",
            "paletteName is one of: wonder, plague, chapel, battle, road, inferno. Use wonder for Alice in Wonderland or other bright storybook worlds. Use plague or inferno or chapel only when the batch is plague, faith, demons, or survival.",
            "lighting is one of: blood-moon, candle, dawn, storm-break, ember, cold-sun, chapel.",
            "weatherBias and scene.weather are one of: fog, rain, storm, ash, snow, clear, embers, spores, mist, smoke.",
            "Each scene: { pageIndex, setting, caption, figures, weather, architecture, mood, light, setpiece }.",
            "setting and caption are short English phrases under 80 characters.",
            "figures: 1 to 4 of { kind, x, depth, scale, flip, action }.",
            "kind is one of: knight, child, monk, peasant, woman, angel, demon, horse, crowd, corpse, priest, king.",
            "action is one of: idle, walk, strike, kneel, speak, raise, fall.",
            "x, depth, scale are numbers. x and depth are 0 to 1. scale is 0.6 to 1.3.",
            "architecture is 1 to 3 of: cathedral, village, ruins, forest, river, road, castle, camp, chapel, field, city, bridge, huts, graveyard.",
            "mood is one of: dread, solemn, tender, fury, sacred, grief, travel.",
            "light uses the lighting enum.",
            "setpiece is null, or { type: battle|dialogue, intensity: 0.3 to 1, lines: 1 to 3 short lines copied from that page }.",
            "Use setpiece only for a real exchange or a battle. Title pages get setpiece null.",
            "salt changes figure placement. Do not repeat one composition for every page.",
            "One scene per input page, with the same pageIndex.",
          ].join(" "),
        },
        { role: "user", content: JSON.stringify(payload) },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`openai ${response.status}`);
  }
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content ?? "";
  const parsed = JSON.parse(content) as { style?: unknown; scenes?: unknown[] };
  const style = needStyle ? sanitizeStyle(parsed.style, local.style) : local.style;
  const byIndex = new Map<number, unknown>();
  if (Array.isArray(parsed.scenes)) {
    for (const scene of parsed.scenes) {
      if (scene && typeof scene === "object" && typeof (scene as { pageIndex?: unknown }).pageIndex === "number") {
        byIndex.set((scene as { pageIndex: number }).pageIndex, scene);
      }
    }
  }
  const scenes = local.scenes.map((fallback) => sanitizeScene(byIndex.get(fallback.pageIndex), fallback));
  return { style, scenes, source: "openai" };
}
