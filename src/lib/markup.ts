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

function normalizeCinemaSvg(markup: string): string {
  return markup.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let next = attrs;
    if (!/\bviewBox\s*=/.test(next)) {
      next += ' viewBox="0 0 1400 800"';
    }
    if (/\bpreserveAspectRatio\s*=/.test(next)) {
      next = next.replace(/\bpreserveAspectRatio\s*=\s*(['"]).*?\1/i, 'preserveAspectRatio="xMidYMid slice"');
    } else {
      next += ' preserveAspectRatio="xMidYMid slice"';
    }
    return `<svg${next}>`;
  });
}

const SCENE_IMAGE_PREFIXES = [
  "data:image/png;base64,",
  "data:image/jpeg;base64,",
  "data:image/webp;base64,",
] as const;

function isAsciiSpace(code: number): boolean {
  return code === 9 || code === 10 || code === 12 || code === 13 || code === 32;
}

function compactDataUrl(raw: string): string {
  let start = 0;
  let end = raw.length;
  while (start < end && isAsciiSpace(raw.charCodeAt(start))) start += 1;
  while (end > start && isAsciiSpace(raw.charCodeAt(end - 1))) end -= 1;
  let spaced = false;
  for (let i = start; i < end; i += 1) {
    if (isAsciiSpace(raw.charCodeAt(i))) {
      spaced = true;
      break;
    }
  }
  if (!spaced) return start === 0 && end === raw.length ? raw : raw.slice(start, end);
  let out = "";
  for (let i = start; i < end; i += 1) {
    if (!isAsciiSpace(raw.charCodeAt(i))) out += raw[i];
  }
  return out;
}

function sceneImagePrefixLength(value: string): number {
  for (const prefix of SCENE_IMAGE_PREFIXES) {
    if (value.startsWith(prefix)) return prefix.length;
  }
  return 0;
}

function isBase64Payload(value: string, start: number): boolean {
  const length = value.length - start;
  if (length < 64) return false;
  let i = start;
  const end = value.length;
  while (i < end) {
    const code = value.charCodeAt(i);
    const alphabet = (code >= 65 && code <= 90)
      || (code >= 97 && code <= 122)
      || (code >= 48 && code <= 57)
      || code === 43
      || code === 47;
    if (!alphabet) break;
    i += 1;
  }
  if (i === start) return false;
  let padding = 0;
  while (i < end && value.charCodeAt(i) === 61) {
    padding += 1;
    i += 1;
  }
  return padding <= 2 && i === end;
}

export function sanitizeSceneImage(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const value = compactDataUrl(raw);
  if (value.length < 80 || value.length > 12_000_000) return "";
  const prefix = sceneImagePrefixLength(value);
  if (!prefix || !isBase64Payload(value, prefix)) return "";
  return value;
}

export function sanitizeCinema(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let cleaned = stripDanger(stripFences(raw));
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(cleaned);
  if (body) cleaned = body[1].trim();
  if (cleaned.length < 40 || cleaned.length > 100_000) return "";
  if (!/<(svg|div|section|style)\b/i.test(cleaned)) return "";
  return normalizeCinemaSvg(cleaned);
}

function sceneBackdrop(markup: string): string {
  return /\bfill\s*=\s*["'](#[0-9a-fA-F]{3,8})["']/.exec(markup)?.[1] ?? "#1c1814";
}

export function cinemaDocument(markup: string): string {
  const backdrop = sceneBackdrop(markup);
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    html, body { margin: 0; height: 100%; background: ${backdrop}; color: #f6ecd8; overflow: hidden; }
    body { display: flex; flex-direction: column; font-family: Georgia, serif; }
    .stage { flex: 1; min-height: 0; position: relative; display: grid; place-items: center; background: ${backdrop}; }
    .stage svg, .stage > div { width: 100%; height: 100%; display: block; }
    .stage svg { object-fit: cover; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }
  </style>
</head>
<body>
  <div class="stage">${markup}</div>
</body>
</html>`;
}
