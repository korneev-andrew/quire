# Quire

Quire is a local illustrated reader. It opens a book as real pages, paints a living miniature behind the text, and stages a short canvas scene when the page is a dialogue or a battle.

The library stays in the browser. Books are stored in IndexedDB as the original file bytes plus a small metadata record. Nothing is uploaded unless `OPENAI_API_KEY` is set; then only a short opening batch and a few nearby pages go to OpenAI.

## Features

- Personal library with search, covers, progress bars, and an add-book slot
- Page-by-page reading with chapter list, page slider, and arrow-key turning
- Animated canvas illustrations that follow the current page
- Staged battle and dialogue scenes on charged pages
- Light, dark, and paper themes; English, Russian, Spanish, German, and French UI
- Font-size steps and a full-page reading mode
- Drag-and-drop, plus a file picker
- Each book remembers its last page; opening a book resumes that page

## Requirements

- Node.js 18.18 or later
- npm

## Quick start

```bash
git clone https://github.com/korneev-andrew/quire.git
cd quire
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

The first visit seeds three public-domain EPUBs:

- *Alice’s Adventures in Wonderland* — Lewis Carroll
- *The Life and Adventures of Robinson Crusoe* — Daniel Defoe
- *The War of the Worlds* — H. G. Wells

Drop a file onto the page, or use **Add a book**. The starter EPUBs live in `public/starter-books/`.

## Optional: OpenAI

Without a key, Quire still illustrates pages from local heuristics. With a key, page direction uses OpenAI chat completions and model `gpt-4.1-nano`. If the request fails, the app falls back to the same local path.

Create `.env.local` in the project root:

```bash
OPENAI_API_KEY=your_key_here
```

Restart `npm run dev` after adding the file. Do not commit `.env.local`.

## Formats

| Format | Notes |
| --- | --- |
| FB2 | FictionBook XML, including `.fb2` inside a zip |
| EPUB | Spine text and cover when the file provides one |
| TXT, TEXT, MD | Plain text, split into paragraphs |
| ZIP | First FB2, EPUB, or text file inside the archive |
| PDF | Text layer only. Scanned PDFs without text are rejected |

PDF reading needs the pdf.js worker. `npm run build` copies it into `public/`; `next.config.ts` also copies it when the dev server starts.

## Using the reader

- Turn pages with the footer controls or `←` `→`
- Open the chapter list from the reader bar
- On a page with a set piece, the spark button shows the staged scene
- `Esc` closes the chapter list, the scene, or full-page mode
- Language, theme, and font size live in the header

Illustrations are generated for the current page and a few pages ahead. The whole book is not directed in advance. A new browser session can paint a slightly different composition for the same page.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on `127.0.0.1:3000` |
| `npm run build` | Copy the PDF worker and build the app |
| `npm start` | Serve the production build on `127.0.0.1:3000` |
| `npm run selfcheck` | Parse the Alice starter EPUB, paginate it, and check local scene direction |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm run lint` | Lint JavaScript and TypeScript with ESLint |
| `npm run lint:css` | Lint CSS with Stylelint |
| `npm run knip` | Find unused files, exports, and dependencies |
| `npm run check` | Run typecheck, ESLint, Stylelint, and knip |

`npm install` sets up a Git pre-commit hook. Each commit runs `npm run check`.

## How illustration works

1. The book is parsed into blocks and packed into pages that fit the current window.
2. An opening batch of pages sets the art direction: palette, motifs, lighting, weather.
3. `/api/direct` turns the current window of pages into scenes: setting, figures, weather, architecture, and an optional battle or dialogue set piece.
4. The canvas paints that scene behind the text. The page itself stays on a readable panel.

The figures are a fixed miniature set drawn on canvas. They are not photographs and not generated image files.

## Project layout

```text
src/app/            Next.js app shell and `/api/direct`
src/components/     Library, reader, canvas stage, and cinema
src/lib/            Parsers, pagination, local direction, painting
scripts/            PDF worker copy and self-check
public/starter-books/    Starter EPUBs
```

## Limitations

- Direction currently talks only to OpenAI, and only when `OPENAI_API_KEY` is present
- PDF support extracts text; it does not OCR scans
- The library is per browser profile. Clearing site data removes saved books
- There is no account system and no server-side library

## Sample books

The starter EPUBs are public-domain editions used as bundled samples.
