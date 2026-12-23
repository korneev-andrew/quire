# Quire

Quire is a local illustrated reader. The library is the root page. Opening a book goes to a separate reading route. When an LLM is available, it paints a page illustration behind the text and can stage a scene for the current page. When the LLM is not used, or a request fails, reading mode has no illustrated background.

The library stays in the browser and is scoped to the local user. Books are stored in IndexedDB as the original file bytes plus a small metadata record. Starter books use ids `1`, `2`, and `3`; later books take the next unused id. Nothing is uploaded unless `OPENAI_API_KEY` is set; then only a short opening batch and a few nearby pages go to OpenAI. The library is not shared with other people.

## Features

- Personal library with search, covers, progress bars, and an add-book slot
- Page-by-page reading with chapter list, page slider, and arrow-key turning
- LLM illustrations that follow the current page
- A Show scene view for the current page when the LLM is available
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

Without a key, Quire does not invent local scenes. Reading mode has no illustrated background, and **Show scene** stays disabled. With a key, illustrations and scenes are built by OpenAI chat completions and model `gpt-4.1-nano`. If a request fails, the illustrated background is removed and **Show scene** is disabled.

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

- The library stays at `/`. Opening a book goes to `/book/1`, `/book/2`, and so on
- The browser back button returns from the page view to the library
- Turn pages with the footer controls or `←` `→`
- Open the chapter list from the reader bar
- When the LLM is available, the spark button shows the scene for the current page
- `Esc` closes the chapter list, the scene, or full-page mode
- Language, theme, and font size live in the header

Illustrations are generated for the current page and a few pages ahead. The whole book is not directed in advance. A new browser session can paint a slightly different composition for the same page.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on `127.0.0.1:3000` |
| `npm run build` | Copy the PDF worker and build the app |
| `npm start` | Serve the production build on `127.0.0.1:3000` |
| `npm run selfcheck` | Parse the Alice starter EPUB and paginate it |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm run lint` | Lint JavaScript and TypeScript with ESLint |
| `npm run lint:css` | Lint CSS with Stylelint |
| `npm run knip` | Find unused files, exports, and dependencies |
| `npm run check` | Run typecheck, ESLint, Stylelint, and knip |

`npm install` sets up a Git pre-commit hook. Each commit runs `npm run check`.

## How illustration works

1. The book is parsed into blocks and packed into pages that fit the current window.
2. An opening batch of pages sets the art direction: palette, motifs, lighting, weather.
3. `/api/direct` asks the LLM for an illustration of the current window of pages, then for a cinema scene of the current page.
4. That illustration sits behind the text. The page itself stays on a readable panel.

The reading background is generated only when the LLM is accessible. Without an LLM, or after an LLM error, reading mode has no illustrated background and does not open a scene.

## Project layout

```text
src/app/            Next.js app shell and `/api/direct`
src/components/     Library, reader, illustration stage, and cinema
src/lib/            Parsers, pagination, and LLM direction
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
