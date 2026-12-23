"use client";

import type { LibraryRecord } from "@/lib/library";
import { progressRatio, type BookProgress } from "@/lib/progress";
import type { Dict } from "@/lib/i18n";

function RemoveIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 7h14" />
      <path d="M9 7V5h6v2" />
      <path d="M8 7l.8 12h6.4L16 7" />
    </svg>
  );
}

function CoverPending() {
  return (
    <span className="cover-pending" aria-hidden="true">
      <span className="cover-pending-glow" />
      <span className="cover-pending-book">
        <span className="cover-pending-page is-left" />
        <span className="cover-pending-page is-right" />
      </span>
      <span className="cover-pending-sheen" />
    </span>
  );
}

export function Library({
  books,
  progress,
  query,
  hot,
  busy,
  openingId,
  error,
  copy,
  onQuery,
  onOpen,
  onRemove,
  onChoose,
}: {
  books: LibraryRecord[];
  progress: Record<string, BookProgress>;
  query: string;
  hot: boolean;
  busy: string | null;
  openingId: string | null;
  error: string | null;
  copy: Dict;
  onQuery: (value: string) => void;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onChoose: () => void;
}) {
  return (
    <main className="library">
      <div className="library-intro">
        <h1>{copy.library}</h1>
        <p>{copy.lede}</p>
      </div>
      <label className="search-box library-search">
        <span className="sr-only">{copy.search}</span>
        <input
          data-testid="library-search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={copy.search}
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {busy && busy !== copy.opening ? <p className="library-busy">{busy}</p> : null}
      {!books.length && query ? <p className="library-empty">{copy.emptySearch}</p> : null}
      <section className="cover-grid" data-testid="cover-grid">
        {books.map((book) => {
          const ratio = progressRatio(progress[book.id]);
          const percent = Math.round(ratio * 100);
          return (
            <article className={`cover-card${openingId === book.id ? " is-opening" : ""}`} key={book.id}>
              <div className="cover-art">
                <button type="button" className="cover-open" data-testid="open-book" onClick={() => onOpen(book.id)} disabled={Boolean(openingId)}>
                  <img src={book.cover} alt="" />
                  {openingId === book.id ? <CoverPending /> : null}
                </button>
                <button
                  type="button"
                  className="cover-remove"
                  data-testid="remove-book"
                  aria-label={copy.remove}
                  title={copy.remove}
                  onClick={() => {
                    if (window.confirm(copy.confirmRemove)) onRemove(book.id);
                  }}
                >
                  <RemoveIcon />
                </button>
              </div>
              <div
                className="cover-progress"
                data-testid="book-progress"
                role="progressbar"
                aria-label={copy.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span style={{ width: percent > 0 ? `${Math.max(percent, 4)}%` : "0%" }} />
              </div>
              <button type="button" className="cover-meta" onClick={() => onOpen(book.id)}>
                <p className="cover-author">{book.author || "—"}</p>
                <h2>{book.title}</h2>
              </button>
            </article>
          );
        })}
        <article className={`cover-card add-slot${hot ? " hot" : ""}`} data-testid="add-slot">
          <button type="button" className="cover-open add-cover" onClick={onChoose}>
            <span className="add-plus">+</span>
            <strong>{copy.addBook}</strong>
            <span>{copy.addHint}</span>
          </button>
          <p className="cover-author">{copy.chooseFile}</p>
          <h2>{copy.addBook}</h2>
        </article>
      </section>
    </main>
  );
}
