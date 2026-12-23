# Quire

Illustrated reader for FB2, EPUB, TXT, and text PDFs. Pages are set as pages. A few pages ahead are turned into living miniatures; the most charged pages also get a staged miniature scene.

The default shelf is *Alice’s Adventures in Wonderland*, *The Life and Adventures of Robinson Crusoe*, and *The War of the Worlds*, served from `public/__cursor/assets/`.

```bash
npm install
npm run dev
```

Open the sample from the shelf, or drop a book onto the page. If `OPENAI_API_KEY` is set, page direction uses `gpt-4.1-nano`. Without it, the same scene schema is filled from the page text so the miniatures still paint.
