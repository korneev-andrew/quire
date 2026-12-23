"use client";

import { cinemaDocument, sanitizeCinema } from "@/lib/markup";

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
  const cinema = sanitizeCinema(markup);
  return (
    <figure className="cinema" data-testid="cinema">
      {cinema ? (
        <iframe
          className="cinema-frame"
          title={caption}
          sandbox=""
          srcDoc={cinemaDocument(cinema, caption)}
        />
      ) : (
        <p className="cinema-pending" data-testid="cinema-caption">{pending ? paintingLabel : caption}</p>
      )}
    </figure>
  );
}
