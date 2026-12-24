import { SCENE_WEIGHTS, clipText, languageName } from "./direction";
import { completeJson, generateScenePng, imageConfigured, isSafetyRejection } from "./llm";
import { sanitizeCinema, sanitizeSceneImage } from "./markup";
import type { DirectRequest, Scene, StyleGuide } from "./types";

function bookFallbackStyle(author: string, title: string): StyleGuide {
  const book = clipText(title, 160) || "this book";
  const writer = clipText(author, 120) || "this author";
  return {
    summary: `Literary book illustration whose medium, period look, and drawing hand belong to ${book} by ${writer}.`,
    palette: "colors native to this book's world, period, and genre",
    motifs: ["book illustration", "period setting", "readable figures"],
  };
}

function readStyle(raw: unknown, fallback: StyleGuide | null, author: string, title: string): StyleGuide {
  const house = bookFallbackStyle(author, title);
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const motifs = Array.isArray(row.motifs)
    ? row.motifs.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 6)
    : fallback?.motifs ?? [];
  return {
    summary: typeof row.summary === "string" && row.summary.trim()
      ? row.summary.trim().slice(0, 220)
      : fallback?.summary ?? house.summary,
    palette: typeof row.palette === "string" && row.palette.trim()
      ? row.palette.trim().slice(0, 120)
      : fallback?.palette ?? house.palette,
    motifs: motifs.length ? motifs : fallback?.motifs ?? house.motifs,
  };
}

function pageEventRules(): string[] {
  return [
    "Read pageText first. pageText is the current page. The plate must show the beings, people, places, weather, objects, and action written on that page.",
    "Name the concrete nouns from pageText. A brief that could illustrate any other page of this book is wrong.",
    "chapterText is only the previous page and the next page. Use it for continuity: unfinished sentences, who is present, and where this moment sits.",
    "If chapterText and pageText differ, pageText wins. Do not illustrate the previous page, the next page, or a later episode from the same part.",
    "Do not replace this page with a typical scene, cover image, or plot summary of the book.",
    "Author and title choose the visual manner, period clothing, and drawing hand. They do not choose the event.",
    "Keep the story beat of a harsh page, and rewrite it as a still literary illustration.",
    "Write the brief the way a careful illustrator prepares an image prompt: same people, beings, place, weather, and action, without graphic harm.",
    "Hunger, plague, battle, or death become a grave still moment: empty fields, rain on grain, weary people standing, closed doors, quiet aftermath. Do not describe corpses, dying bodies, killing, blood, wounds, or weapons in use.",
    "The image API must be able to accept this brief. A literary rewrite is required. Do not paste violent wording from the page.",
  ];
}

function styleChoiceRules(): string[] {
  return [
    "Choose the visual manner from the author and the title of this book: period, genre, literary tradition, and the illustration look that belongs to this work.",
    "Name a concrete medium and drawing hand that fit this author and this title, such as watercolor, ink, woodcut, engraving, oil, tempera, or another finished book-illustration medium.",
    "Keep one manner for the whole book. Page and neighboring context change the event, place, and mood. They do not change the book's visual identity.",
    "A different author or a different title should look different. Do not apply one house style, one painter, or one medium to every book.",
    "Use what you know of this author's period and this title's literary tradition for the look. Do not use plot knowledge to replace the page.",
    "If style is present, reuse it. Do not invent a new manner for this page.",
    "If style is null, return style { summary, palette, motifs } chosen from the author and the title. summary: one English art-direction sentence naming the medium and manner of this book. palette: colors of this book. motifs: 2 to 6 visual traits of this manner, not objects that must appear on every page.",
  ];
}

type SceneBrief = {
  scene: string;
  subject: string;
  details: string;
  constraints: string;
};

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
    "Paint the whole plate in the manner chosen for this author and this title: landscape, architecture, people, animals, clothing, objects, and light.",
    "Use the medium, stroke or line, and color of that book. Faces, hands, hair, cloth, sky, water, trees, and rooms belong to the same illustration hand.",
    "Do not make a photorealistic scene, a smooth digital render, or a cinematic film still.",
    "Do not paste one famous painting, one modern franchise look, or one default painter onto every book.",
    "The drawing hand follows the form. It does not erase a face, a hand, a foot, or the event on the page.",
    "It must feel pictorial and soulful: a composed plate with light, air, and a clear focal place.",
    "Read the given text and choose the register from that text. Quiet pages stay intimate. Wonder stays colorful. A tense page may feel grave. Do not force epic or rainbow color onto a plain page.",
    "Rewrite the page as a literary book illustration: the same people, place, and action, described as a finished plate in this book's manner. Do not paste the raw page text into the image brief.",
    "Match this author's world, period, and genre. Draw the named people, creatures, places, and objects as this page presents them.",
    "Use the book's established look for named characters. A girl from the story has hair, a face, and clothing; do not replace her with a bald doll or a blank mannequin.",
    "Avoid stock castles when the page is not about them, random glowing orbs, emoji faces, clipart icons, watermarks, and decorative frames full of fake lettering.",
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
    "Neighboring pages set continuity, place, weather, and mood. Title and author choose the book's visual manner and keep the book.",
    ...pageEventRules(),
    ...styleChoiceRules(),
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
    "Neighboring pages set continuity, place, weather, and mood. Title and author choose the book's visual manner and keep the book.",
    ...pageEventRules(),
    ...styleChoiceRules(),
    ...bookPlateRules(language, lang),
    "scene: place, time of day, weather, architecture, and atmosphere from this page, using neighboring pages only for continuity.",
    "subject: who is present on this page, what they are doing, body framing, relative scale, gaze, and how they hold or touch named objects. Describe the action as a painted book scene.",
    "For people, say full body visible and feet included unless the page text hides part of the body. Name hair, face, period clothing, and natural hands.",
    "If the page names angels, spirits, or other beings, paint those beings and their action. Do not swap them for ordinary villagers unless the page itself shows those villagers.",
    "details: visible materials, lighting, colors, and the visual medium of this author and this title. Describe the handling for the landscape, the people, and the light in that book's manner.",
    "constraints: what must stay out. Exclude extra text, letters, captions, logos, watermarks, and speech bubbles. Require a finished landscape or room to every edge. Keep out any person, place, or event that this page does not support.",
    "Write scene, subject, details, and constraints in English so the image model can follow them.",
    "Write those sections as a positive illustration brief. Name the people, beings, place, clothing, light, action, and this book's medium. Do not quote the page.",
    "Describe the visible plate only. If the page is biblical, keep winged figures, sky, sea, rain, and fields.",
    `caption: short ${language} phrase under 90 characters. Do not put this caption in the picture.`,
    "Return { style?, caption, scene, subject, details, constraints }.",
  ].join(" ");
}

function paintPrompt(input: DirectRequest, style: StyleGuide, revised: string): string {
  return [
    "A literary book illustration that fills a reading page. Landscape, finished to every edge.",
    `Manner: ${style.summary}. Palette: ${style.palette}.`,
    `Book look: ${clipText(input.title, 160)} by ${clipText(input.author, 120)}.`,
    revised,
    "People and beings have complete bodies, readable faces, hair, and period clothing.",
    "No lettering in the picture.",
  ].join(" ");
}

function briefFallback(style: StyleGuide): SceneBrief {
  return {
    scene: "A literary book plate of this page's place, weather, and figures, painted as a still moment.",
    subject: "The people and beings of this page, full body visible, in the place named by the page.",
    details: `${style.summary}. ${style.palette}.`,
    constraints: "No extra text, logos, or watermarks. Keep out events from other pages.",
  };
}

const IMAGE_BLOCK = /\b(gore|gory|guts|blood|bloody|corpse|corpses|cadaver|cadavers|kill|kills|killed|killing|murder|murdered|murdering|slaughter|slaughtered|massacre|massacred|dying|died|death|deaths|dead|wound|wounds|wounded|injury|injured|injuries|torture|tortured|behead|beheaded|dismember|dismembered|starve|starving|starved|starvation|famine|plague|smite|smiting|strike down|attack|attacking|devour|devoured|devouring)\b/i;

function softenText(value: string): string {
  return value
    .replace(/\b(corpses?|cadavers?|dead bodies|body bags?)\b/gi, "distant still figures")
    .replace(/\b(blood|bloody|gore|gory|guts)\b/gi, "")
    .replace(/\b(kill(?:ing|ed|s)?|murder(?:ing|ed|s)?|slaughter(?:ing|ed|s)?|massacre[sd]?)\b/gi, "")
    .replace(/\b(dying|died|deaths?|dead)\b/gi, "weary")
    .replace(/\b(starv(?:e|ing|ed|ation)|famines?)\b/gi, "thin harvest")
    .replace(/\bplagues?\b/gi, "illness")
    .replace(/\b(wound(?:ed|s|ing)?|injur(?:y|ed|ies)|mutilat(?:e|ed|ion))\b/gi, "weariness")
    .replace(/\b(torture[sd]?|behead(?:ed|ing)?|dismember(?:ed|ing)?)\b/gi, "")
    .replace(/\b(smite[sd]?|smiting|strike down|attack(?:ing|ed|s)?)\b/gi, "")
    .replace(/\b(devour(?:ed|ing|s)?)\b/gi, "gather")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function softenBrief(brief: SceneBrief): SceneBrief {
  return {
    scene: softenText(brief.scene) || brief.scene,
    subject: softenText(brief.subject) || brief.subject,
    details: softenText(brief.details) || brief.details,
    constraints: softenText(brief.constraints) || "No extra text or logos.",
  };
}

function safeVisual(text: string): string {
  const cleaned = softenText(text);
  if (cleaned && !IMAGE_BLOCK.test(cleaned)) return cleaned;
  return cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => softenText(sentence))
    .filter((sentence) => sentence && !IMAGE_BLOCK.test(sentence))
    .join(" ");
}

function briefParagraph(brief: SceneBrief): string {
  return safeVisual([brief.scene, brief.subject, brief.details].filter(Boolean).join(" "));
}

function revisePrompt(strict: boolean): string {
  return [
    "You write one revised image prompt, the way a chat model revises a user request before painting. Return JSON only.",
    "Describe only what is visible in one still literary book plate: figures, place, weather, clothing, light, and action.",
    "Keep the same beings, people, landscape, and story beat of this page.",
    "If the page is biblical or religious, paint a traditional book plate of winged figures, sky, sea, rain, fields, and people.",
    "Show hardship as weather, bent grain, a thin harvest, and weary people standing in a quiet valley.",
    "Do not narrate harm, punishment, or the plot of the page. Do not quote the page.",
    "Do not list forbidden subjects and do not write instructions about what not to draw.",
    "Write 70 to 130 English words. Return { prompt }.",
    strict
      ? "Use calm classical illustration language. Name only figures, landscape, weather, and clothing."
      : "Keep the plate recognizable as this page.",
  ].join(" ");
}

async function reviseImagePrompt(
  input: DirectRequest,
  style: StyleGuide,
  brief: SceneBrief,
  strict: boolean,
): Promise<string> {
  const fallback = briefParagraph(brief) || "A literary book plate of the figures and place of this page.";
  try {
    const parsed = await completeJson(revisePrompt(strict), JSON.stringify({
      pageText: clipText(input.pageText, 2200),
      nearby: clipText(input.chapterText, 1400),
      brief,
      manner: style.summary,
    }), 800);
    const row = parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
    const prompt = typeof row.prompt === "string" ? safeVisual(row.prompt) : "";
    if (prompt) return prompt.slice(0, 900);
  } catch {
    /* The local visual paragraph still goes to the image model. */
  }
  return fallback.slice(0, 900);
}

async function paintBrief(input: DirectRequest, style: StyleGuide, brief: SceneBrief): Promise<string> {
  const safe = softenBrief(brief);
  const revised = await reviseImagePrompt(input, style, safe, false);
  try {
    return sanitizeSceneImage(await generateScenePng(paintPrompt(input, style, revised)));
  } catch (error) {
    if (!isSafetyRejection(error)) throw error;
  }
  const calmer = await reviseImagePrompt(input, style, safe, true);
  return sanitizeSceneImage(await generateScenePng(paintPrompt(input, style, calmer)));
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
    chapterText: clipText(input.chapterText, 1400),
    pageText: clipText(input.pageText, 2200),
    pageIndex: input.pageIndex,
    style: input.style,
  };
  const parsed = await completeJson(scenePrompt(input.lang), JSON.stringify(payload), 8000);
  if (!parsed || typeof parsed !== "object") throw new Error("llm json");
  const body = parsed as { style?: unknown; scenes?: unknown[] };
  const style = readStyle(needStyle ? body.style : input.style, input.style, input.author, input.title);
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
    chapterText: clipText(input.chapterText, 1400),
    pageText: clipText(input.pageText, 2200),
    pageIndex: input.pageIndex,
    style: input.style,
  };
  const parsed = await completeJson(imageBriefPrompt(input.lang), JSON.stringify(payload), 2000);
  if (!parsed || typeof parsed !== "object") throw new Error("llm json");
  const body = parsed as Record<string, unknown>;
  const style = readStyle(needStyle ? body.style : input.style, input.style, input.author, input.title);
  const caption = clipCaption(body.caption, captionFallback(input.lang));
  const fallback = briefFallback(style);
  const brief = softenBrief({
    scene: clipField(body.scene, 700, fallback.scene),
    subject: clipField(body.subject, 700, fallback.subject),
    details: clipField(body.details, 700, fallback.details),
    constraints: clipField(body.constraints, 500, fallback.constraints),
  });
  const cinema = await paintBrief(input, style, brief);
  if (!cinema) throw new Error("image empty");
  return { style, scenes: [{ pageIndex: input.pageIndex, caption, art: "", cinema }] };
}

export async function directWithModel(input: DirectRequest): Promise<{ style: StyleGuide; scenes: Scene[] }> {
  if (imageConfigured()) return directPngScene(input);
  return directSvgScene(input);
}
