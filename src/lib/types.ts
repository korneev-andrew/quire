export type BlockKind = "part" | "title" | "subtitle" | "paragraph" | "poem" | "epigraph";

export type Block = {
  id: string;
  kind: BlockKind;
  text: string;
  chapter: string | null;
};

export type Book = {
  title: string;
  author: string;
  year: string;
  lang: string;
  sourceName: string;
  blocks: Block[];
  cover?: string;
};

export type Line = {
  id: string;
  text: string;
  kind: BlockKind;
  chapter: string | null;
  continued?: boolean;
};

export type Page = {
  index: number;
  lines: Line[];
  chapter: string | null;
  text: string;
};

export type FigureKind =
  | "knight"
  | "child"
  | "monk"
  | "peasant"
  | "woman"
  | "angel"
  | "demon"
  | "horse"
  | "crowd"
  | "corpse"
  | "priest"
  | "king";

export type FigureAction = "idle" | "walk" | "strike" | "kneel" | "speak" | "raise" | "fall";

export type Architecture =
  | "cathedral"
  | "village"
  | "ruins"
  | "forest"
  | "river"
  | "road"
  | "castle"
  | "camp"
  | "chapel"
  | "field"
  | "city"
  | "bridge"
  | "huts"
  | "graveyard";

export type Weather =
  | "fog"
  | "rain"
  | "storm"
  | "ash"
  | "snow"
  | "clear"
  | "embers"
  | "spores"
  | "mist"
  | "smoke";

export type Mood = "dread" | "solemn" | "tender" | "fury" | "sacred" | "grief" | "travel";

export type Light =
  | "blood-moon"
  | "candle"
  | "dawn"
  | "storm-break"
  | "ember"
  | "cold-sun"
  | "chapel";

export type Palette = {
  skyTop: string;
  skyBottom: string;
  haze: string;
  land: string;
  landFar: string;
  gold: string;
  blood: string;
  bone: string;
  ink: string;
  fire: string;
  cloth: string;
  water: string;
};

export type Actor = {
  kind: FigureKind;
  x: number;
  depth: number;
  scale: number;
  flip: boolean;
  action: FigureAction;
};

export type Setpiece = {
  type: "battle" | "dialogue";
  intensity: number;
  lines: string[];
};

export type Scene = {
  pageIndex: number;
  setting: string;
  caption: string;
  figures: Actor[];
  weather: Weather;
  architecture: Architecture[];
  motion: string[];
  mood: Mood;
  light: Light;
  setpiece: Setpiece | null;
  seed: number;
  source: "openai" | "local";
};

export type StyleGuide = {
  era: string;
  mood: string;
  paletteName: string;
  palette: Palette;
  motifs: string[];
  lighting: Light;
  weatherBias: Weather;
  line: string;
  summary: string;
};

export type DirectRequest = {
  salt: number;
  style: StyleGuide | null;
  batch: string[] | null;
  pages: { index: number; text: string }[];
};

export type DirectResponse = {
  style: StyleGuide;
  scenes: Scene[];
  source: "openai" | "local";
};
