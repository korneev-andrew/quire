const PALETTES = [
  ["#1f4d4a", "#f0d48a", "#f7efe0"],
  ["#7a2e24", "#f3e0c4", "#fff8ee"],
  ["#243656", "#e8c27a", "#f4efe6"],
  ["#3d4a28", "#e6d3a3", "#f7f1e4"],
  ["#4a2740", "#efc9a0", "#fbf4ea"],
  ["#2c2a28", "#d7b56a", "#f3ead8"],
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.slice(0, 6);
}

export function fallbackCover(title: string, author: string): string {
  const [bg, accent, ink] = PALETTES[hash(title + author) % PALETTES.length];
  const titleLines = wrap(title || "Untitled", 16);
  const authorLine = escapeXml(author || "Unknown author");
  const tspans = titleLines
    .map((line, i) => `<tspan x="36" dy="${i === 0 ? 0 : 34}">${escapeXml(line)}</tspan>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540" viewBox="0 0 360 540">
    <rect width="360" height="540" fill="${bg}"/>
    <rect x="18" y="18" width="324" height="504" fill="none" stroke="${accent}" stroke-width="2"/>
    <text x="36" y="120" fill="${accent}" font-family="Georgia, serif" font-size="28">${tspans}</text>
    <text x="36" y="470" fill="${ink}" font-family="Georgia, serif" font-size="18">${authorLine}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function withCover(title: string, author: string, cover?: string): string {
  return cover && cover.startsWith("data:image/") ? cover : fallbackCover(title, author);
}
