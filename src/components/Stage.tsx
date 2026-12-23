"use client";

import { sanitizeArt } from "@/lib/markup";

export function Stage({ art }: { art: string }) {
  const svg = sanitizeArt(art);
  if (!svg) return null;
  return (
    <div className="stage" data-testid="art-stage" aria-hidden>
      <div className="stage-art" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}
