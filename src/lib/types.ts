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

export type StyleGuide = {
  summary: string;
  palette: string;
  motifs: string[];
};

export type Scene = {
  pageIndex: number;
  caption: string;
  art: string;
  cinema: string;
};

export type DirectKind = "scene";

export type DirectRequest = {
  salt: number;
  kind: DirectKind;
  style: StyleGuide | null;
  lang: string;
  author: string;
  title: string;
  chapter: string;
  chapterText: string;
  pageText: string;
  pageIndex: number;
};

export type DirectOk = {
  ok: true;
  style: StyleGuide;
  scenes: Scene[];
};

export type DirectResponse = DirectOk | {
  ok: false;
  reason: "unavailable" | "failed";
};
