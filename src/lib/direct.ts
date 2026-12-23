import { mixSeed, mulberry32 } from "./rng";
import type {
  Actor,
  Architecture,
  DirectRequest,
  DirectResponse,
  FigureAction,
  FigureKind,
  Light,
  Mood,
  Palette,
  Scene,
  Setpiece,
  StyleGuide,
  Weather,
} from "./types";

export const PALETTES: Record<string, Palette> = {
  plague: {
    skyTop: "#161226",
    skyBottom: "#7a5344",
    haze: "#cbb59a",
    land: "#3c2b22",
    landFar: "#6a5142",
    gold: "#e4c16a",
    blood: "#8d2f2a",
    bone: "#f0e2cf",
    ink: "#140e0c",
    fire: "#e07a3a",
    cloth: "#6d2434",
    water: "#3e5160",
  },
  chapel: {
    skyTop: "#12182e",
    skyBottom: "#3d4e78",
    haze: "#d9d0bf",
    land: "#2a241c",
    landFar: "#4e4638",
    gold: "#f0d48a",
    blood: "#7a3038",
    bone: "#f4ead8",
    ink: "#121016",
    fire: "#f0a35a",
    cloth: "#3d3158",
    water: "#2c3d55",
  },
  battle: {
    skyTop: "#1c1614",
    skyBottom: "#6a5348",
    haze: "#c2b2a2",
    land: "#3a2e26",
    landFar: "#5c4a3c",
    gold: "#d7b15a",
    blood: "#9a3228",
    bone: "#e6d5c0",
    ink: "#120e0c",
    fire: "#d8652e",
    cloth: "#7a2e2a",
    water: "#3a4550",
  },
  road: {
    skyTop: "#243044",
    skyBottom: "#b08968",
    haze: "#e4d2b8",
    land: "#5a4632",
    landFar: "#8a7058",
    gold: "#e6c27a",
    blood: "#7d3a32",
    bone: "#f3e6d2",
    ink: "#1a140f",
    fire: "#e08a40",
    cloth: "#5c3a3a",
    water: "#4d6878",
  },
  wonder: {
    skyTop: "#6aa7d8",
    skyBottom: "#f0d9a0",
    haze: "#f6ead0",
    land: "#4f7a45",
    landFar: "#7ea36a",
    gold: "#e8c56a",
    blood: "#b2454a",
    bone: "#fff4dc",
    ink: "#1c2418",
    fire: "#e08948",
    cloth: "#3d5f9a",
    water: "#4f86a8",
  },
  inferno: {
    skyTop: "#14080c",
    skyBottom: "#6a2418",
    haze: "#c49a78",
    land: "#2a1612",
    landFar: "#4a2820",
    gold: "#e8b85a",
    blood: "#a62820",
    bone: "#ead4bc",
    ink: "#100806",
    fire: "#ff7a32",
    cloth: "#4a1420",
    water: "#2a3338",
  },
};

const FIGURES: FigureKind[] = ["knight", "child", "monk", "peasant", "woman", "angel", "demon", "horse", "crowd", "corpse", "priest", "king"];
const ACTIONS: FigureAction[] = ["idle", "walk", "strike", "kneel", "speak", "raise", "fall"];
const ARCH: Architecture[] = ["cathedral", "village", "ruins", "forest", "river", "road", "castle", "camp", "chapel", "field", "city", "bridge", "huts", "graveyard"];
const WEATHERS: Weather[] = ["fog", "rain", "storm", "ash", "snow", "clear", "embers", "spores", "mist", "smoke"];
const MOODS: Mood[] = ["dread", "solemn", "tender", "fury", "sacred", "grief", "travel"];
const LIGHTS: Light[] = ["blood-moon", "candle", "dawn", "storm-break", "ember", "cold-sun", "chapel"];

function count(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

type Scores = Record<string, number>;

function scoreText(text: string): Scores {
  const t = text.toLowerCase();
  return {
    plague: count(t, /чум|мор[аеу]|бубон|гни[лйе]|труп|могил|кладбищ|покойник|зараз|болезн|язв|черн\p{M}*ая смерть|падаль|лихорад|plague|pestilence|corpse|graveyard/giu),
    sacred: count(t, /бог|господ|ангел|свят|молит|церк|собор|крест|монах|алтар|храм|священ|монахин|епископ|месс|ладан|икон|god|angel|church|chapel|prayer|holy/giu),
    war: count(t, /битв|войн|меч|кров|доспех|стрел|рыцар|воин|рать|клинок|щит|копь|удар|сеч|шлем|знам|осад|коп[ьея]|battle|sword|soldier|army|war\b/giu),
    demon: count(t, /люцифер|дьявол|демон|падш|сатан|бес[аыу]?|адск|преиспод|нечист|devil|demon|lucifer/giu),
    fire: count(t, /огн|плам|кост[её]р|пожар|свеч|факел|угол|пепел|зол[аы]|fire|flame|candle|torch/giu),
    child: count(t, /девочк|дит[яе]|ребён|ребен|отрок|малыш|сирот|\balice\b|\bgirl\b|\bchild\b|\bsister\b/giu),
    knight: count(t, /рыцар|томас|доспех|меч|шлем|конь|лошад|knight|armour|armor/giu),
    night: count(t, /ноч|лун|тьм|мрак|сумер|полноч|night|moon|dark/giu),
    rain: count(t, /дожд|ливень|гроз|гром|ливн|rain|storm|thunder/giu),
    snow: count(t, /снег|вьюг|метел|иней|мороз|snow|frost/giu),
    river: count(t, /рек[аеиу]|мост|брод|вод[аыуе]|river|pool|sea|water/giu),
    village: count(t, /деревн|село|селен|хижин|изб[аеуы]|village|cottage|garden/giu),
    forest: count(t, /лес[ауе]|рощ|чащ|деревь|forest|wood|tree|hedge/giu),
    city: count(t, /город|авиньон|улиц|площад|ворот|city|street|town/giu),
    castle: count(t, /замок|крепост|башн|стен[аыуе]|castle|palace|tower/giu),
    grave: count(t, /кладбищ|могил|крест[аы]? на|похорон|гроб|\bgraveyard\b|\bgraves\b|funeral/giu),
    road: count(t, /дорог|тракт|пут[ьие]|шли|шёл|шла|ехали|road|path|walked|hall|passage/giu),
    wonder: count(t, /\balice\b|rabbit|wonderland|queen|hatter|caterpillar|duchess|gryphon|turtle|croquet|tea-party|dormouse|march hare/giu),
    talk: count(t, /(^|\n)\s*[—–-]|«[^»]{2,80}»|[“"][^”"]{6,120}[”"]/g),
  };
}

function pickPalette(scores: Scores): { name: string; palette: Palette } {
  if (scores.wonder >= 2) return { name: "wonder", palette: PALETTES.wonder };
  if (scores.plague >= 2) return { name: "plague", palette: PALETTES.plague };
  if (scores.demon > 4 && scores.fire > 2) return { name: "inferno", palette: PALETTES.inferno };
  if (scores.war >= scores.sacred && scores.war >= 3) return { name: "battle", palette: PALETTES.battle };
  if (scores.sacred >= 4) return { name: "chapel", palette: PALETTES.chapel };
  if (scores.road + scores.village >= 3 && scores.war < 2) return { name: "road", palette: PALETTES.road };
  return { name: "road", palette: PALETTES.road };
}

export function styleFromBatch(batch: string[]): StyleGuide {
  const scores = scoreText(batch.join("\n"));
  const { name, palette } = pickPalette(scores);
  const motifs = Object.entries(scores)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id]) => id);
  const lighting: Light = scores.wonder >= 2 ? "dawn" : scores.demon > scores.sacred ? "blood-moon" : scores.sacred > 3 ? "chapel" : scores.night > 2 ? "blood-moon" : "cold-sun";
  const weatherBias: Weather = scores.wonder >= 2 ? "clear" : scores.snow > 1 ? "snow" : scores.rain > scores.plague && scores.rain > 2 ? "rain" : scores.plague >= 2 ? "fog" : scores.fire > 3 ? "embers" : "mist";
  const summary = motifs.includes("wonder")
    ? "A sunlit garden, a rabbit-hole, and a strange tea party"
    : motifs.includes("plague") || motifs.includes("demon")
      ? "Plague, faith, and night dread"
      : motifs.includes("war")
        ? "War, ash, and a hard road"
        : "A travelling road, weather, and the people on it";
  return {
    era: motifs.includes("wonder") ? "wonderland" : "story",
    mood: summary,
    paletteName: name,
    palette,
    motifs: motifs.length ? motifs : ["road", "travel"],
    lighting,
    weatherBias,
    line: "tempered gold miniature",
    summary,
  };
}

const ARCH_WORDS: [Architecture, RegExp][] = [
  ["cathedral", /собор|церк|храм|аббат|cathedral|church/iu],
  ["chapel", /часовн|алтар|chapel|altar/iu],
  ["village", /деревн|село|селен|village|garden|cottage/iu],
  ["huts", /хижин|изб|hut|house/iu],
  ["forest", /лес|рощ|чащ|forest|wood|tree|hedge/iu],
  ["river", /рек[аеиу]|вод[аы]|river|pool|sea/iu],
  ["bridge", /мост|bridge/iu],
  ["castle", /замок|крепост|башн|castle|palace/iu],
  ["city", /город|авиньон|улиц|city|street|court/iu],
  ["graveyard", /кладбищ|могил|\bgraveyard\b|\bgraves\b/iu],
  ["camp", /лагер|шат[её]р|кост[её]р|camp|tent/iu],
  ["ruins", /руин|развал|обгор|ruin/iu],
  ["road", /дорог|тракт|road|path|hall|passage|rabbit-hole/iu],
  ["field", /поле|равнин|луг|\bfield\b|\bbank\b|meadow|garden/iu],
];

function architectures(text: string, style: StyleGuide, rng: () => number): Architecture[] {
  const found: Architecture[] = [];
  for (const [name, re] of ARCH_WORDS) {
    if (re.test(text) && !found.includes(name)) found.push(name);
  }
  if (!found.length) {
    const pool: Architecture[] = style.motifs.includes("wonder")
      ? ["field", "forest", "village", "road", "huts"]
      : style.motifs.includes("war")
        ? ["field", "castle", "ruins", "road"]
        : ["village", "road", "forest", "huts"];
    if (style.motifs.includes("sacred")) pool.unshift("cathedral", "chapel");
    found.push(pool[Math.floor(rng() * pool.length)] ?? "road");
  }
  if (found.length === 1 && rng() > 0.4) {
    const extra = rng() > 0.5 ? "road" : "forest";
    if (!found.includes(extra)) found.push(extra);
  }
  return found.slice(0, 2);
}

function figuresFor(text: string, scores: Scores, rng: () => number, plate: boolean): Actor[] {
  const kinds: FigureKind[] = [];
  if (scores.knight) kinds.push("knight");
  if (scores.child) kinds.push("child");
  if (scores.demon) kinds.push("demon");
  if (scores.sacred && /ангел|angel/i.test(text)) kinds.push("angel");
  if (/монах|аббат|monk|abbot/i.test(text)) kinds.push("monk");
  if (/священ|епископ|кардинал|priest|bishop/i.test(text)) kinds.push("priest");
  if (/корол|принц|герцог|\bking\b|\bqueen\b|prince|duke/i.test(text)) kinds.push("king");
  if (/женщи|дама|мать|вдов|duchess|sister|\bwoman\b|\blady\b/i.test(text)) kinds.push("woman");
  if (/конь|лошад|horse/i.test(text)) kinds.push("horse");
  if (/rabbit|hatter|caterpillar|mouse|gryphon|turtle|dormouse|hare/i.test(text)) kinds.push("peasant");
  if (scores.war >= 3 || /cards|soldiers|jury|crowd/i.test(text)) kinds.push("crowd");
  if (scores.plague >= 2 && rng() > 0.4) kinds.push("corpse");
  if (!kinds.length) kinds.push(plate ? "child" : rng() > 0.5 ? "peasant" : "child");
  const unique = FIGURES.filter((kind) => kinds.includes(kind)).slice(0, 4);
  const xs = unique.map((_, i) => 0.2 + (0.6 * (i + 0.5)) / unique.length + (rng() - 0.5) * 0.05);
  return unique.map((kind, i) => {
    let action: FigureAction = "idle";
    if (kind === "crowd" || kind === "knight" && scores.road) action = "walk";
    if (kind === "knight" && scores.war >= 3) action = "strike";
    if (kind === "child") action = "idle";
    if (kind === "monk" || kind === "priest" || kind === "angel") action = rng() > 0.6 ? "raise" : "idle";
    if (kind === "corpse") action = "fall";
    if (scores.talk >= 2 && (kind === "knight" || kind === "child" || kind === "woman" || kind === "monk")) action = "speak";
    return {
      kind,
      x: Math.min(0.86, Math.max(0.14, xs[i])),
      depth: kind === "crowd" ? 0.62 : 0.08 + rng() * 0.25,
      scale: kind === "child" ? 0.72 : kind === "crowd" ? 0.85 : 0.9 + rng() * 0.25,
      flip: i % 2 === 1,
      action,
    };
  });
}

function weatherFor(scores: Scores, style: StyleGuide, rng: () => number): Weather {
  if (scores.snow) return "snow";
  if (scores.rain >= 2) return scores.rain > 3 ? "storm" : "rain";
  if (scores.fire >= 3) return "embers";
  if (scores.plague >= 3) return rng() > 0.45 ? "spores" : "fog";
  if (style.paletteName === "wonder") return rng() > 0.55 ? "clear" : "mist";
  if (scores.night) return rng() > 0.5 ? "mist" : "fog";
  const shift: Weather[] = [style.weatherBias, "mist", "fog", "clear"];
  return shift[Math.floor(rng() * shift.length)] ?? style.weatherBias;
}

function lightFor(scores: Scores, style: StyleGuide, rng: () => number): Light {
  if (scores.fire >= 3) return "ember";
  if (scores.sacred >= 2 && scores.night) return rng() > 0.5 ? "chapel" : "candle";
  if (scores.night || scores.demon) return rng() > 0.35 ? "blood-moon" : "candle";
  if (/рассвет|утр/i.test(style.mood) || /рассвет|утром/i.test("")) return "dawn";
  const neighbors: Light[] = [style.lighting, "cold-sun", "dawn", "candle"];
  return neighbors[Math.floor(rng() * (1 + (rng() > 0.7 ? 2 : 0)))] ?? style.lighting;
}

function moodFor(scores: Scores): Mood {
  if (scores.war >= 4) return "fury";
  if (scores.child && scores.knight && scores.war < 3) return "tender";
  if (scores.plague >= 2 && scores.sacred) return "dread";
  if (scores.grave || scores.plague >= 3) return "grief";
  if (scores.sacred >= 3) return "sacred";
  if (scores.road || scores.village) return "travel";
  return "solemn";
}

function dialogueLines(text: string): string[] {
  const rows = text.split(/\n/).map((row) => row.trim()).filter(Boolean);
  const spoken = rows.filter((row) => /^[—–-]/.test(row) || /«[^»]{6,}»/.test(row) || /[“"][^”"]{6,}[”"]/.test(row));
  const pool = spoken.length ? spoken : rows.filter((row) => row.length > 40 && row.length < 180);
  return pool.slice(0, 3).map((row) => (row.length > 140 ? `${row.slice(0, 136).trim()}…` : row));
}

function setpieceFor(text: string, scores: Scores): Setpiece | null {
  if (text.trim().length < 220) return null;
  const lines = dialogueLines(text);
  const spoken = lines.filter((line) => /^[—–-]/.test(line) || line.includes("«") || /[“"]/.test(line)).length;
  const dialogue = spoken >= 2 && scores.talk >= 3;
  const battle = scores.war >= 5 || (scores.war >= 4 && scores.demon >= 2);
  if (battle && scores.war >= scores.talk) {
    return { type: "battle", intensity: Math.min(1, 0.45 + scores.war / 12), lines: lines.length ? lines : [text.split("\n").find((row) => row.length > 30)?.slice(0, 140) ?? ""] };
  }
  if (dialogue) {
    return { type: "dialogue", intensity: Math.min(1, 0.4 + scores.talk / 10), lines };
  }
  if (battle) {
    return { type: "battle", intensity: 0.55, lines };
  }
  return null;
}

const PLACE: Partial<Record<Architecture, string>> = {
  cathedral: "Cathedral",
  chapel: "Chapel",
  village: "Garden",
  huts: "Cottage",
  forest: "Wood",
  river: "Water",
  bridge: "Bridge",
  castle: "Palace",
  city: "Court",
  graveyard: "Graveyard",
  camp: "Camp",
  ruins: "Ruins",
  road: "Path",
  field: "Field",
};

const WEATHER_EN: Partial<Record<Weather, string>> = {
  fog: "in fog",
  mist: "in mist",
  rain: "in rain",
  storm: "in a storm",
  ash: "in ash",
  snow: "in snow",
  embers: "by firelight",
  spores: "in thick air",
  smoke: "in smoke",
  clear: "under a clear sky",
};

function settingPhrase(arch: Architecture[], weather: Weather, chapterPlate: boolean, text: string): string {
  if (chapterPlate) {
    const name = text.split("\n")[0]?.trim() ?? "";
    return name.length < 48 ? name : "Chapter plate";
  }
  const place = PLACE[arch[0] ?? "road"] ?? "Path";
  const air = WEATHER_EN[weather] ?? "";
  return `${place} ${air}`.trim();
}

export function directPage(text: string, index: number, style: StyleGuide, salt: number): Scene {
  const seed = mixSeed(text, salt, index);
  const rng = mulberry32(seed);
  const scores = scoreText(text);
  const plate = text.trim().length < 160;
  const weather = plate ? style.weatherBias : weatherFor(scores, style, rng);
  const light = plate ? style.lighting : lightFor(scores, style, rng);
  const architecture: Architecture[] = plate
    ? (style.motifs.includes("wonder") ? ["field", "forest"] : style.motifs.includes("sacred") ? ["cathedral", "road"] : ["village", "road"])
    : architectures(text, style, rng);
  const figures = figuresFor(text, scores, rng, plate);
  const setpiece = plate ? null : setpieceFor(text, scores);
  const mood = plate ? "solemn" : moodFor(scores);
  const setting = settingPhrase(architecture, weather, plate, text);
  const motion = [
    weather === "rain" || weather === "storm" ? "rain" : weather === "snow" ? "snow" : "drift",
    light === "candle" || light === "chapel" || light === "ember" ? "flicker" : "glow",
    "banner",
  ];
  return {
    pageIndex: index,
    setting,
    caption: setting,
    figures,
    weather,
    architecture,
    motion,
    mood,
    light,
    setpiece,
    seed,
    source: "local",
  };
}

export function directWindow(input: DirectRequest): DirectResponse {
  const batch = (input.batch ?? []).map((item) => item.slice(0, 2000)).slice(0, 8);
  const style = input.style ?? styleFromBatch(batch.length ? batch : input.pages.map((page) => page.text));
  const scenes = input.pages.slice(0, 4).map((page) => directPage(page.text.slice(0, 4500), page.index, style, input.salt));
  return { style, scenes, source: "local" };
}

export function coverStyle(): StyleGuide {
  return styleFromBatch([
    "Alice sat on the bank with her sister. A White Rabbit ran past, and Alice followed it down the rabbit-hole into Wonderland, a garden, a tea-party, and the Queen.",
  ]);
}

export function coverScene(): Scene {
  const style = coverStyle();
  return {
    pageIndex: -1,
    setting: "The river bank, before the rabbit-hole",
    caption: "The river bank, before the rabbit-hole",
    figures: [
      { kind: "child", x: 0.38, depth: 0.12, scale: 0.82, flip: false, action: "walk" },
      { kind: "woman", x: 0.54, depth: 0.1, scale: 1.02, flip: true, action: "idle" },
      { kind: "peasant", x: 0.72, depth: 0.28, scale: 0.78, flip: true, action: "walk" },
    ],
    weather: "clear",
    architecture: ["field", "forest", "river"],
    motion: ["drift", "glow", "banner"],
    mood: "tender",
    light: "dawn",
    setpiece: null,
    seed: 1865,
    source: "local",
  };
}

export function isEnum<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function sanitizeScene(raw: unknown, fallback: Scene): Scene {
  if (!raw || typeof raw !== "object") return fallback;
  const row = raw as Record<string, unknown>;
  const figuresIn = Array.isArray(row.figures) ? row.figures : [];
  const figures: Actor[] = [];
  for (const item of figuresIn.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const fig = item as Record<string, unknown>;
    if (!isEnum(fig.kind, FIGURES)) continue;
    const x = typeof fig.x === "number" ? fig.x : 0.5;
    figures.push({
      kind: fig.kind,
      x: Math.min(0.9, Math.max(0.1, x)),
      depth: Math.min(1, Math.max(0, typeof fig.depth === "number" ? fig.depth : 0.2)),
      scale: Math.min(1.4, Math.max(0.55, typeof fig.scale === "number" ? fig.scale : 1)),
      flip: Boolean(fig.flip),
      action: isEnum(fig.action, ACTIONS) ? fig.action : "idle",
    });
  }
  const architecture = (Array.isArray(row.architecture) ? row.architecture : [])
    .filter((item): item is Architecture => isEnum(item, ARCH))
    .slice(0, 3);
  let setpiece: Setpiece | null = fallback.setpiece;
  if ("setpiece" in row) {
    if (row.setpiece == null) setpiece = null;
    else if (typeof row.setpiece === "object") {
      const piece = row.setpiece as Record<string, unknown>;
      if (piece.type === "battle" || piece.type === "dialogue") {
        const lines = Array.isArray(piece.lines)
          ? piece.lines.filter((line): line is string => typeof line === "string" && line.trim().length > 0).slice(0, 3)
          : [];
        setpiece = {
          type: piece.type,
          intensity: Math.min(1, Math.max(0.3, typeof piece.intensity === "number" ? piece.intensity : 0.6)),
          lines: lines.length ? lines : fallback.setpiece?.lines ?? [],
        };
      }
    }
  }
  return {
    pageIndex: fallback.pageIndex,
    setting: typeof row.setting === "string" && row.setting.trim() ? row.setting.trim().slice(0, 90) : fallback.setting,
    caption: typeof row.caption === "string" && row.caption.trim() ? row.caption.trim().slice(0, 90) : fallback.caption,
    figures: figures.length ? figures : fallback.figures,
    weather: isEnum(row.weather, WEATHERS) ? row.weather : fallback.weather,
    architecture: architecture.length ? architecture : fallback.architecture,
    motion: fallback.motion,
    mood: isEnum(row.mood, MOODS) ? row.mood : fallback.mood,
    light: isEnum(row.light, LIGHTS) ? row.light : fallback.light,
    setpiece,
    seed: fallback.seed ^ 17,
    source: "openai",
  };
}

export function sanitizeStyle(raw: unknown, fallback: StyleGuide): StyleGuide {
  if (!raw || typeof raw !== "object") return fallback;
  const row = raw as Record<string, unknown>;
  const name = typeof row.paletteName === "string" && PALETTES[row.paletteName] ? row.paletteName : fallback.paletteName;
  const motifs = Array.isArray(row.motifs) ? row.motifs.filter((item) => typeof item === "string").slice(0, 6) as string[] : fallback.motifs;
  return {
    ...fallback,
    paletteName: name,
    palette: PALETTES[name] ?? fallback.palette,
    motifs: motifs.length ? motifs : fallback.motifs,
    lighting: isEnum(row.lighting, LIGHTS) ? row.lighting : fallback.lighting,
    weatherBias: isEnum(row.weatherBias, WEATHERS) ? row.weatherBias : fallback.weatherBias,
    summary: typeof row.summary === "string" && row.summary.trim() ? row.summary.trim().slice(0, 120) : fallback.summary,
    mood: typeof row.summary === "string" && row.summary.trim() ? row.summary.trim().slice(0, 120) : fallback.mood,
  };
}
