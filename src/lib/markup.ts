const UNSAFE_BLOCK = /<\s*(script|iframe|object|embed|foreignObject|foreignobject)\b[\s\S]*?<\s*\/\s*\1\s*>/gi;
const UNSAFE_TAG = /<\s*\/?\s*(script|iframe|object|embed|link|meta|base|form|input|button|textarea|foreignObject|foreignobject)\b[^>]*>/gi;
const EVENT_ATTR = /\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL = /\s+(href|src|xlink:href|xlink:src)\s*=\s*(['"])\s*(?:javascript|data:text\/html)[^'"]*\2/gi;
const CSS_IMPORT = /@import\b[^;]*;?/gi;
const CSS_EXPRESSION = /expression\s*\(/gi;

function stripFences(raw: string): string {
  return raw.replace(/^\s*```(?:svg|html|xml)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
}

function stripDanger(raw: string): string {
  return raw
    .replace(UNSAFE_BLOCK, "")
    .replace(UNSAFE_TAG, "")
    .replace(EVENT_ATTR, "")
    .replace(JS_URL, "")
    .replace(CSS_IMPORT, "")
    .replace(CSS_EXPRESSION, "invalid(")
    .replace(/<\s*use\b([^>]*)>/gi, (_match, attrs: string) => {
      const href = /(?:href|xlink:href)\s*=\s*(['"])(.*?)\1/i.exec(attrs);
      if (href && !href[2].startsWith("#")) return "";
      return `<use${attrs}>`;
    });
}

export function sanitizeArt(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = stripDanger(stripFences(raw));
  const match = /<svg\b[\s\S]*<\/svg>/i.exec(cleaned);
  if (!match) return "";
  const svg = match[0].trim();
  if (svg.length < 40 || svg.length > 80_000) return "";
  return svg;
}

export function sanitizeCinema(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let cleaned = stripDanger(stripFences(raw));
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(cleaned);
  if (body) cleaned = body[1].trim();
  if (cleaned.length < 40 || cleaned.length > 100_000) return "";
  if (!/<(svg|div|section|style)\b/i.test(cleaned)) return "";
  return cleaned;
}

export function cinemaDocument(markup: string, caption: string): string {
  const safeCaption = caption
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    html, body { margin: 0; height: 100%; background: #120e0c; color: #f6ecd8; overflow: hidden; }
    body { display: flex; flex-direction: column; font-family: Georgia, serif; }
    .stage { flex: 1; min-height: 0; position: relative; }
    .stage svg, .stage > div { width: 100%; height: 100%; display: block; }
    p.caption { margin: 0; padding: 0.7rem 0.9rem 0.9rem; font-size: 0.98rem; line-height: 1.4; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }
  </style>
</head>
<body>
  <div class="stage">${markup}</div>
  <p class="caption">${safeCaption}</p>
</body>
</html>`;
}
