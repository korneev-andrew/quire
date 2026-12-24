"use client";

import { cinemaDocument, sanitizeCinema, sanitizeSceneImage } from "@/lib/markup";
import { CoverPending } from "./CoverPending";

export function Cinema({
  markup,
  caption,
  pending,
  paintingLabel,
}: {
  markup: string;
  caption: string;
  pending: boolean;
  paintingLabel: string;
}) {
  const image = sanitizeSceneImage(markup);
  const cinema = image ? "" : sanitizeCinema(markup);
  const label = caption || paintingLabel;
  return (
    <figure className="cinema" data-testid="cinema">
      {image ? (
        <img className="cinema-image" src={image} alt={label} />
      ) : cinema ? (
        <iframe
          className="cinema-frame"
          title={label}
          sandbox=""
          srcDoc={cinemaDocument(cinema)}
        />
      ) : pending ? (
        <div className="cinema-pending" data-testid="cinema-pending" aria-busy="true" aria-label={paintingLabel}>
          <CoverPending />
        </div>
      ) : null}
    </figure>
  );
}
