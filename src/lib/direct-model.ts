import { SCENE_WEIGHTS, clipText, languageName } from "./direction";
import { completeJson, generateScenePng, imageConfigured, isSafetyRejection } from "./llm";
import { sanitizeCinema, sanitizeSceneImage } from "./markup";
import type { DirectRequest, Scene, StyleGuide } from "./types";

const VAN_GOGH: StyleGuide = {
  summary: "Vincent van Gogh post-impressionist oil: thick directional impasto on landscape, figures, clothing, rooms, and light.",
  palette: "chrome yellow, cobalt, ultramarine, viridian, ochre, and burnt sienna",
  motifs: ["impasto", "directional brushstrokes", "expressive light"],
};

function readStyle(raw: unknown, fallback: StyleGuide | null): StyleGuide {
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const motifs = Array.isArray(row.motifs)
    ? row.motifs.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 6)
    : fallback?.motifs ?? [];
  return {
    summary: typeof row.summary === "string" && row.summary.trim()
      ? row.summary.trim().slice(0, 160)
      : fallback?.summary ?? VAN_GOGH.summary,
    palette: typeof row.palette === "string" && row.palette.trim()
      ? row.palette.trim().slice(0, 120)
      : fallback?.palette ?? VAN_GOGH.palette,
    motifs: motifs.length ? motifs : fallback?.motifs ?? VAN_GOGH.motifs,
  };
}

function clipCaption(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 140) : fallback;
}

function clipField(value: unknown, max: number, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback;
}

function captionFallback(lang: string): string {
  if (lang === "ru") return "По этой странице";
  if (lang === "es") return "De esta página";
  if (lang === "de") return "Von dieser Seite";
  if (lang === "fr") return "De cette page";
  return "From this page";
}

function bookPlateRules(language: string, lang: string): string[] {
  return [
    "Make a book illustration, not generic AI slop.",
    "Paint the whole plate in the manner of Vincent van Gogh: landscape, architecture, people, animals, clothing, objects, and light.",
    "Use thick oil impasto and visible directional brushstrokes. Color carries the mood. Faces, hands, hair, cloth, sky, water, trees, and rooms are all painted, not photographed.",
    "Do not make a photorealistic scene, a smooth digital render, or a cinematic film still.",
    "Do not paste Starry Night onto every page. Use swirling strokes when sky, water, wind, trees, or lamplight call for them. A quiet or dark page can stay closer to The Potato Eaters or The Bedroom: heavy paint and colored light, still Van Gogh.",
    "Brushstrokes follow the form. They do not erase a face, a hand, a foot, or the event on the page.",
    "It must feel pictorial and soulful: a composed plate with light, air, and a clear focal place.",
    "Read the given text and choose the register from that text. Quiet pages stay intimate. Wonder stays colorful. A tense page may feel grave. Do not force epic or rainbow color onto a plain page.",
    "Rewrite the page as a literary book illustration: the same people, place, and action, described as a painting. Do not paste the raw page text into the image brief.",
    "Match this author's world, period, and genre. Draw the named people, creatures, places, and objects as this book presents them.",
    "Use the book's established look for named characters. A girl from the story has hair, a face, and clothing; do not replace her with a bald doll or a blank mannequin.",
    "Avoid stock castles, random glowing orbs, emoji faces, clipart icons, neon cyberpunk, watermarks, and decorative frames full of fake lettering.",
    "No gore. Keep shapes readable.",
    `Any readable text in the picture or caption must be in ${language}. UI language: ${lang}.`,
    `caption: short ${language} phrase under 90 characters.`,
  ];
}

function scenePrompt(lang: string): string {
  const language = languageName(lang);
  return [
    "You illustrate a reading app. Return JSON only.",
    "Task: one looping scene for this page, drawn inside the page in place of the text.",
    "Fill the page panel. Put this page's people, action, and setting in the scene itself.",
    `Weights: page ${Math.round(SCENE_WEIGHTS.page * 100)}, chapter ${Math.round(SCENE_WEIGHTS.chapter * 100)}, title ${Math.round(SCENE_WEIGHTS.title * 100)}, author ${Math.round(SCENE_WEIGHTS.author * 100)}.`,
    "The page text is the main source. Show what is actually written there. Do not invent another event.",
    "Chapter text sets place, weather, architecture, and mood. Title and author keep the book.",
    ...bookPlateRules(language, lang),
    "Do not include scripts, event handlers, foreignObject, external images, or links.",
    "Keep markup free of comments and unused ids. Spend shapes on faces, hair, clothing, hands, feet, and the place.",
    "Draw every person as a complete, natural figure from this book: head, neck, clothed torso, two arms, two hands, two legs, and two feet, unless the page text itself hides part of the body.",
    "Give the figure period clothing, hair, posture, and a readable face with eyes, nose, and mouth that belong to this author, book, and character. Hair must be drawn. Hands must join the arms and hold the tool, weapon, or object named on the page.",
    "If the page is indoors, draw the room: floor, walls, and the shelves, table, or door named by the text. Do not leave a blank field with a few floating icons.",
    "Do not crop furniture at the canvas edge unless the page text places it half out of view. Props must rest on a surface or be held by a hand.",
    "The people and animals are the subject. Draw them large, in the center, with complete bodies. Make clothing, face, hands, and feet readable. Do not shrink them into the distance or reduce people to tiny marks.",
    "Do not draw stick figures, pictogram people, missing limbs, extra limbs, melted or floating body parts, or disconnected joints.",
    "Named animals and creatures need a complete readable body of that kind, with head, legs, and tail if the animal has one, not a blob, dash, or scribble.",
    "If the page names a leopard, lion, bird, horse, or other creature, draw that animal so it can be recognized: head, torso, legs or wings, and tail when the animal has one. A spotted oval is not a leopard.",
    "Finish the whole landscape. Draw sky, horizon, ground or water, and the place from the text. Trees, shore, boat, shelter, and tools must look finished and rest on the ground.",
    "The drawing must fill the canvas. Do not leave empty unfinished regions, floating objects, a blank band, or a narrow strip of picture inside empty margins.",
    "Draw the landscape to every edge of the canvas.",
    "Keep every head, hand, foot, and animal fully inside the central 70 percent of the canvas, so a little edge crop cannot cut a body.",
    "Use viewBox=\"0 0 1400 800\" and preserveAspectRatio=\"xMidYMid slice\" so the plate fills the page and figures keep natural proportions.",
    "The painting manner is always Vincent van Gogh. If style is present, keep its book motifs and rewrite summary and palette into Van Gogh paint.",
    "If style is null, also return style { summary, palette, motifs } in Van Gogh terms. summary: one English art-direction sentence. motifs: 2 to 6 nouns.",
    "scenes: [{ pageIndex, caption, cinema }]. cinema: HTML or SVG with CSS animation, 12 to 18 seconds, looping.",
    "One scene, same pageIndex.",
  ].join(" ");
}

function imageBriefPrompt(lang: string): string {
  const language = languageName(lang);
  return [
    "You direct one still book illustration for a reading app. Return JSON only.",
    "Define the result first: a landscape plate, 1536x1024, that replaces this page's text.",
    "Organize the brief as labeled sections: scene, subject, details, and constraints.",
    `Weights: page ${Math.round(SCENE_WEIGHTS.page * 100)}, chapter ${Math.round(SCENE_WEIGHTS.chapter * 100)}, title ${Math.round(SCENE_WEIGHTS.title * 100)}, author ${Math.round(SCENE_WEIGHTS.author * 100)}.`,
    "The page text is the main source. Show what is actually written there. Do not invent another event.",
    "Chapter text sets place, weather, architecture, and mood. Title and author keep the book.",
    ...bookPlateRules(language, lang),
    "scene: place, time of day, weather, architecture, and atmosphere from the chapter and page.",
    "subject: who is present, what they are doing, body framing, relative scale, gaze, and how they hold or touch named objects. Describe the action as a painted book scene.",
    "For people, say full body visible and feet included unless the page text hides part of the body. Name hair, face, period clothing, and natural hands.",
    "details: visible materials, lighting, colors, and the visual medium. Describe Van Gogh handling for the landscape, the people, and the light: impasto, stroke direction, and complementary color.",
    "constraints: what must stay out. Exclude extra text, letters, captions, logos, watermarks, and speech bubbles. Require a finished landscape or room to every edge.",
    "Write scene, subject, details, and constraints in English so the image model can follow them.",
    "Write those sections as a positive illustration brief. Name the people, place, clothing, light, and action. Do not quote the page, and do not list forbidden topics.",
    `caption: short ${language} phrase under 90 characters. Do not put this caption in the picture.`,
    "The painting manner is always Vincent van Gogh. If style is present, keep its book motifs and rewrite summary and palette into Van Gogh paint.",
    "If style is null, also return style { summary, palette, motifs } in Van Gogh terms. summary: one English art-direction sentence. motifs: 2 to 6 nouns.",
    "Return { style?, caption, scene, subject, details, constraints }.",
  ].join(" ");
}

function calmImagePrompt(input: DirectRequest, style: StyleGuide): string {
  return [
    "Intended use: a literary book illustration that fills a reading page. Landscape 1536x1024. Paint it entirely in the manner of Vincent van Gogh.",
    "",
    "Scene:",
    `A painted moment from ${clipText(input.title, 160)} by ${clipText(input.author, 120)}, chapter ${clipText(input.chapter, 120)}.`,
    "Show the place and the people of this chapter as a composed book plate.",
    "",
    "Subject:",
    "People from the chapter, full body visible, feet included, natural hands, hair, period clothing, and a readable face.",
    "",
    "Details:",
    `Paint handling: ${VAN_GOGH.summary} Palette: ${VAN_GOGH.palette}.`,
    `Book motifs inside that handling: ${style.summary}. Palette: ${style.palette}. Motifs: ${style.motifs.join(", ")}.`,
    "Visual medium: post-impressionist oil paint with thick impasto and directional brushstrokes.",
    "",
    "Constraints:",
    "No gore.",
    "No text, letters, captions, titles, logos, watermarks, or speech bubbles in the image.",
    "Finish the landscape or room to every edge.",
  ].join("\n");
}

function imagePrompt(input: DirectRequest, style: StyleGuide, brief: {
  scene: string;
  subject: string;
  details: string;
  constraints: string;
}): string {
  return [
    "Intended use: a still book illustration that fills a reading page. Landscape 1536x1024. Paint it entirely in the manner of Vincent van Gogh.",
    "",
    "Scene:",
    brief.scene,
    `Book: ${clipText(input.title, 160)} by ${clipText(input.author, 120)}. Chapter: ${clipText(input.chapter, 120)}.`,
    "",
    "Subject:",
    brief.subject,
    "People: full body visible, feet included, natural hands, hair, period clothing, and a readable face, unless the page text hides part of the body.",
    "Gaze and hands follow the action of the page. Named animals need a complete readable body of that kind.",
    "",
    "Details:",
    `Paint handling: ${VAN_GOGH.summary} Palette: ${VAN_GOGH.palette}.`,
    `Book motifs inside that handling: ${style.summary}. Palette: ${style.palette}. Motifs: ${style.motifs.join(", ")}.`,
    brief.details,
    "Visual medium: post-impressionist oil paint. Thick impasto and directional brushstrokes cover the landscape, the room, the figures, their clothing and faces, and the light.",
    "Sky, water, foliage, walls, and cloth show the stroke. Light is painted color, not a photographic sun or studio lamp.",
    "Keep the scene readable. Do not turn it into a copy of one famous canvas, and do not add stars unless the page is a night sky.",
    "Quiet pages stay intimate. Wonder stays colorful. A tense page may feel grave.",
    "",
    "Constraints:",
    "Show only what this page supports. Do not invent another event.",
    "Paint this as a literary book illustration of the page. No gore.",
    "No text, letters, captions, titles, logos, watermarks, or speech bubbles in the image.",
    "No photorealism, smooth skin, cinematic lighting, stick figures, missing limbs, extra limbs, bald featureless heads, cropped bodies, or unfinished empty regions.",
    "Finish the landscape or room to every edge.",
    brief.constraints,
  ].join("\n");
}

async function directSvgScene(input: DirectRequest): Promise<{ style: StyleGuide; scenes: Scene[] }> {
  const needStyle = !input.style;
  const payload = {
    salt: input.salt,
    lang: input.lang,
    weights: SCENE_WEIGHTS,
    author: clipText(input.author, 120),
    title: clipText(input.title, 160),
    chapter: clipText(input.chapter, 120),
    chapterText: clipText(input.chapterText, 800),
    pageText: clipText(input.pageText, 2200),
    pageIndex: input.pageIndex,
    style: input.style,
  };
  const parsed = await completeJson(scenePrompt(input.lang), JSON.stringify(payload), 8000);
  if (!parsed || typeof parsed !== "object") throw new Error("llm json");
  const body = parsed as { style?: unknown; scenes?: unknown[] };
  const style = readStyle(needStyle ? body.style : input.style, input.style);
  const raw = Array.isArray(body.scenes)
    ? body.scenes.find((scene) => scene && typeof scene === "object" && (scene as { pageIndex?: unknown }).pageIndex === input.pageIndex)
      ?? body.scenes[0]
    : null;
  if (!raw || typeof raw !== "object") throw new Error("llm empty");
  const row = raw as Record<string, unknown>;
  const caption = clipCaption(row.caption, captionFallback(input.lang));
  const cinema = sanitizeCinema(row.cinema);
  if (!cinema) throw new Error("llm empty");
  return { style, scenes: [{ pageIndex: input.pageIndex, caption, art: "", cinema }] };
}

async function directPngScene(input: DirectRequest): Promise<{ style: StyleGuide; scenes: Scene[] }> {
  const needStyle = !input.style;
  const payload = {
    salt: input.salt,
    lang: input.lang,
    weights: SCENE_WEIGHTS,
    author: clipText(input.author, 120),
    title: clipText(input.title, 160),
    chapter: clipText(input.chapter, 120),
    chapterText: clipText(input.chapterText, 800),
    pageText: clipText(input.pageText, 2200),
    pageIndex: input.pageIndex,
    style: input.style,
  };
  const parsed = await completeJson(imageBriefPrompt(input.lang), JSON.stringify(payload), 2000);
  if (!parsed || typeof parsed !== "object") throw new Error("llm json");
  const body = parsed as Record<string, unknown>;
  const style = readStyle(needStyle ? body.style : input.style, input.style);
  const caption = clipCaption(body.caption, captionFallback(input.lang));
  const brief = {
    scene: clipField(body.scene, 700, clipText(input.chapter, 120) || clipText(input.title, 160)),
    subject: clipField(body.subject, 700, "The people of this page, in the place named by the chapter."),
    details: clipField(body.details, 700, `${style.summary}. ${style.palette}.`),
    constraints: clipField(body.constraints, 500, "No extra text, logos, or watermarks."),
  };
  let cinema = "";
  try {
    cinema = sanitizeSceneImage(await generateScenePng(imagePrompt(input, style, brief)));
  } catch (error) {
    if (!isSafetyRejection(error)) throw error;
    cinema = sanitizeSceneImage(await generateScenePng(calmImagePrompt(input, style)));
  }
  if (!cinema) throw new Error("image empty");
  return { style, scenes: [{ pageIndex: input.pageIndex, caption, art: "", cinema }] };
}

export async function directWithModel(input: DirectRequest): Promise<{ style: StyleGuide; scenes: Scene[] }> {
  if (imageConfigured()) return directPngScene(input);
  return directSvgScene(input);
}
