"use client";

import { forwardRef } from "react";
import type { Dict } from "@/lib/i18n";
import type { Page as BookPage, Scene } from "@/lib/types";
import { Cinema } from "./Cinema";

export const Page = forwardRef<HTMLDivElement, {
  bookKey: string;
  author: string;
  page: BookPage | null;
  index: number;
  pageCount: number;
  turn: number;
  sceneOpen: boolean;
  canShowScene: boolean;
  scene: Scene | null;
  copy: Dict;
}>(function Page({
  bookKey,
  author,
  page,
  index,
  pageCount,
  turn,
  sceneOpen,
  canShowScene,
  scene,
  copy,
}, bodyRef) {
  const showScene = sceneOpen && canShowScene;
  return (
    <article className="page-card" data-testid="page-card">
      <div className="page-kicker">{page?.chapter ?? author}</div>
      <div className={`page-body${showScene ? " is-scene" : ""}`} ref={bodyRef} data-testid="page-text">
        <div className="page-turn" key={`${bookKey}:${index}:${turn}`}>
          {page ? page.lines.map((line) => (
            <p key={line.id} className={`ln kind-${line.kind}${line.continued ? " is-continued" : ""}`} data-testid="line">
              {line.text}
            </p>
          )) : <p>{copy.layingOut}</p>}
        </div>
        {showScene ? (
          <Cinema
            key={`${bookKey}:${index}:${scene?.cinema ? "ready" : "wait"}`}
            markup={scene?.cinema ?? ""}
            caption={scene?.caption ?? copy.painting}
            pending={!scene?.cinema}
            paintingLabel={copy.painting}
          />
        ) : null}
      </div>
      <div className="page-foot">{pageCount ? `${index + 1} ${copy.of} ${pageCount}` : "—"}</div>
    </article>
  );
});
