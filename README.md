# Quire

Quire is a local illustrated reader. The library is the root page. Opening a book goes to a separate reading route. When an LLM is available, it can stage a scene in place of the page text. When the LLM is not used, or a request fails, reading mode shows the page text only.

The library stays in the browser and is scoped to the local user. Books are stored in IndexedDB as the original file bytes plus a small metadata record. Starter books use ids `1`, `2`, and `3`; later books take the next unused id. Nothing is uploaded unless a supported LLM key is set; then the author, title, current chapter, and current page text go to that provider. The library is not shared with other people.

## Features

- Personal library with search, covers, progress bars, and an add-book slot
- Page-by-page reading with chapter list, page slider, and arrow-key turning
- LLM page scenes that follow the book
- A Show scene view for the current page when the LLM is available
- Light, dark, and paper themes; English, Russian, Spanish, German, and French UI
- Font-size steps and a full-page reading mode
- Drag-and-drop, plus a file picker
- Each book remembers its last page; opening a book resumes that page

## Requirements

- Node.js 22 or later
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

## Optional: LLM

Without a key, Quire does not invent local scenes, and **Show scene** stays disabled. With a key, scenes go through the Vercel AI SDK. The first matching key wins:

- `OPENAI_API_KEY` uses `gpt-6-luna` for the scene brief and `gpt-image-2.6-flare` for a PNG plate
- `ANTHROPIC_API_KEY` uses `claude-haiku-5-5`
- `GOOGLE_GENERATIVE_AI_API_KEY` uses `gemini-3.5-flash-lite`
- `AI_GATEWAY_API_KEY` uses Vercel AI Gateway with `openai/gpt-6-luna` and `openai/gpt-image-2.6-flare`

If a request fails, **Show scene** is disabled.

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
- When the LLM is available, the spark button shows the scene for the current page. Turning the page keeps scene mode on and shows the scene for the new page
- `Esc` closes the chapter list, the scene, or full-page mode
- Language, theme, and font size live in the header

The scene is generated for the current page text. Its visual manner follows the author and the book title, so different books do not share one house style. Requests are cached, so revisiting a page does not spend tokens again. Any readable text in the generated scene follows the selected UI language.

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

1. The book is parsed into blocks and packed into pages that fit the current reading window. Full-page mode uses the larger page and packs the text that fits there.
2. The first scene request sets the art direction from the author and the book title: medium, palette, and motifs. Later pages of the same book reuse that manner.
3. `/api/direct` asks for a scene only when Show scene is open. The prompt uses the author, book title, chapter, current page text, and the previous and next pages, with different weights. Author and title choose the visual manner. The current page chooses the event; neighboring pages supply continuity. With an OpenAI or Gateway key, Luna writes a brief in scene, subject, details, and constraints, then revises that brief into a short visual prompt before Flare renders a PNG. Other providers still return an SVG scene.
4. Show scene replaces the page text with the scene. Cached results are reused when the same page is opened again. Input text is clipped. The brief uses low reasoning so the plate can plan figures and the place before drawing.

Scenes are generated only when the LLM is accessible. Without an LLM, or after an LLM error, reading mode does not open a scene.

## Project layout

```text
src/app/            Next.js app shell and `/api/direct`
src/components/     Library, reader, and cinema
src/lib/            Parsers, pagination, and LLM direction
scripts/            PDF worker copy and self-check
public/starter-books/    Starter EPUBs
```

## Limitations

- Direction talks to an LLM only when `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, or `AI_GATEWAY_API_KEY` is present
- PDF support extracts text; it does not OCR scans
- The library is per browser profile. Clearing site data removes saved books
- There is no account system and no server-side library

## Sample books

The starter EPUBs are public-domain editions used as bundled samples.
