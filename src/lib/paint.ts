import { mulberry32 } from "./rng";
import type { Actor, Architecture, FigureKind, Palette, Scene, StyleGuide } from "./types";

export type Camera = { x: number; y: number; zoom: number; shake: number };
export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  kind: "rain" | "ash" | "ember" | "snow" | "spore" | "mist";
};

export const STILL: Camera = { x: 0, y: 0, zoom: 1, shake: 0 };

function rgb(input: string): [number, number, number] {
  const hex = /^#?([0-9a-f]{6})$/i.exec(input.trim());
  if (hex) {
    const h = hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const parts = input.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (parts) return [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  return [28, 18, 16];
}

export function mix(a: string, b: string, t: number): string {
  const A = rgb(a);
  const B = rgb(b);
  const u = Math.min(1, Math.max(0, t));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * u)).join(",")})`;
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function unit(seed: number, i: number): number {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, stroke: string, width = 1.5) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

function skyColors(style: StyleGuide, scene: Scene): { top: string; bottom: string } {
  const pal = style.palette;
  switch (scene.light) {
    case "blood-moon":
      return { top: mix(pal.skyTop, "#120814", 0.35), bottom: mix(pal.skyBottom, pal.blood, 0.45) };
    case "candle":
      return { top: mix(pal.skyTop, "#1a120c", 0.2), bottom: mix(pal.skyBottom, pal.fire, 0.28) };
    case "dawn":
      return { top: mix(pal.skyTop, "#243456", 0.25), bottom: mix(pal.gold, pal.skyBottom, 0.35) };
    case "storm-break":
      return { top: mix(pal.ink, pal.skyTop, 0.4), bottom: mix(pal.haze, pal.land, 0.55) };
    case "ember":
      return { top: mix("#1a0808", pal.skyTop, 0.4), bottom: mix(pal.fire, pal.blood, 0.35) };
    case "chapel":
      return { top: mix("#14182e", pal.skyTop, 0.45), bottom: mix(pal.skyBottom, "#6a5a38", 0.35) };
    default:
      return { top: pal.skyTop, bottom: mix(pal.skyBottom, pal.haze, 0.18) };
  }
}

function drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, style: StyleGuide, scene: Scene, time: number) {
  const { top, bottom } = skyColors(style, scene);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mix(top, bottom, 0.55));
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const moonX = w * (0.72 + (scene.seed % 20) / 200);
  const moonY = h * 0.16;
  const glow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, w * 0.28);
  const moonColor = scene.light === "blood-moon" || scene.light === "ember" ? style.palette.blood : style.palette.gold;
  glow.addColorStop(0, rgba(moonColor, 0.55));
  glow.addColorStop(1, rgba(moonColor, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h * 0.6);
  ctx.beginPath();
  ctx.arc(moonX, moonY, scene.light === "cold-sun" ? 28 : 18, 0, Math.PI * 2);
  ctx.fillStyle = mix(style.palette.bone, moonColor, scene.light === "blood-moon" ? 0.55 : 0.15);
  ctx.fill();
  ctx.strokeStyle = rgba(style.palette.gold, 0.8);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let i = 0; i < 48; i++) {
    const sx = unit(scene.seed, 120 + i) * w;
    const sy = unit(scene.seed, 220 + i) * h * 0.46;
    ctx.globalAlpha = 0.25 + unit(scene.seed, 320 + i) * 0.7;
    ctx.fillStyle = style.palette.bone;
    ctx.fillRect(sx, sy, i % 9 === 0 ? 2.2 : 1.3, i % 9 === 0 ? 2.2 : 1.3);
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 4; i++) {
    const cx = ((unit(scene.seed, i) * w + time * (6 + i * 3)) % (w + 200)) - 100;
    const cy = h * (0.08 + unit(scene.seed, i + 4) * 0.22);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 + i * 18, 16 + i * 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(style.palette.haze, 0.08);
    ctx.fill();
  }
}

function drawHills(ctx: CanvasRenderingContext2D, w: number, gy: number, pal: Palette, seed: number) {
  const far = gy - 70;
  ctx.beginPath();
  ctx.moveTo(0, far);
  for (let x = 0; x <= w; x += 28) {
    const y = far - Math.sin(x * 0.008 + seed) * 18 - unit(seed, x) * 16;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, gy + 40);
  ctx.lineTo(0, gy + 40);
  ctx.closePath();
  fillStroke(ctx, pal.landFar, rgba(pal.gold, 0.25), 1);

  ctx.beginPath();
  ctx.moveTo(0, gy - 24);
  for (let x = 0; x <= w; x += 36) {
    const y = gy - 20 - Math.sin(x * 0.01 + seed * 0.2) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, gy + 80);
  ctx.lineTo(0, gy + 80);
  ctx.closePath();
  ctx.fillStyle = pal.land;
  ctx.fill();
}

function drawGround(ctx: CanvasRenderingContext2D, w: number, h: number, gy: number, pal: Palette) {
  const g = ctx.createLinearGradient(0, gy - 10, 0, h);
  g.addColorStop(0, mix(pal.land, pal.ink, 0.15));
  g.addColorStop(1, pal.ink);
  ctx.fillStyle = g;
  ctx.fillRect(0, gy - 8, w, h - gy + 8);
  ctx.strokeStyle = rgba(pal.gold, 0.35);
  ctx.beginPath();
  ctx.moveTo(0, gy);
  ctx.bezierCurveTo(w * 0.3, gy + 8, w * 0.7, gy - 6, w, gy + 2);
  ctx.stroke();
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette, broken: boolean) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(s, s);
  ctx.strokeStyle = mix(pal.ink, pal.landFar, 0.3);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -78);
  if (!broken) {
    ctx.moveTo(0, -50);
    ctx.lineTo(-22, -70);
    ctx.moveTo(0, -40);
    ctx.lineTo(18, -62);
  } else {
    ctx.moveTo(0, -48);
    ctx.lineTo(16, -36);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCathedral(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette, time: number) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.rect(-46, -120, 92, 120);
  fillStroke(ctx, mix(pal.land, pal.ink, 0.25), pal.gold, 1.4);
  ctx.beginPath();
  ctx.rect(-16, -168, 32, 78);
  fillStroke(ctx, mix(pal.ink, pal.land, 0.4), pal.gold, 1.2);
  ctx.beginPath();
  ctx.moveTo(0, -214);
  ctx.lineTo(18, -166);
  ctx.lineTo(-18, -166);
  ctx.closePath();
  fillStroke(ctx, pal.ink, pal.gold, 1.3);
  ctx.beginPath();
  ctx.moveTo(0, -214);
  ctx.lineTo(0, -228);
  ctx.moveTo(-6, -222);
  ctx.lineTo(6, -222);
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const rose = 0.55 + Math.sin(time * 1.4) * 0.15;
  ctx.beginPath();
  ctx.arc(0, -78, 13, 0, Math.PI * 2);
  ctx.fillStyle = mix(pal.gold, pal.blood, rose);
  ctx.fill();
  ctx.strokeStyle = pal.gold;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -91);
  ctx.lineTo(0, -65);
  ctx.moveTo(-13, -78);
  ctx.lineTo(13, -78);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-12, -28);
  ctx.quadraticCurveTo(0, -48, 12, -28);
  ctx.lineTo(12, 0);
  ctx.fillStyle = mix(pal.ink, pal.blood, 0.3);
  ctx.fill();
  ctx.stroke();
  for (const wx of [-30, 30]) {
    ctx.fillStyle = rgba(pal.gold, 0.75);
    ctx.fillRect(wx - 3, -96, 6, 16);
  }
  ctx.restore();
}

function drawVillage(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette, seed: number, time: number) {
  for (let i = 0; i < 5; i++) {
    const hx = x + (i - 2) * 28 * s;
    const hs = s * (0.75 + unit(seed, i) * 0.4);
    ctx.save();
    ctx.translate(hx, gy);
    ctx.scale(hs, hs);
    ctx.beginPath();
    ctx.rect(-16, -28, 32, 28);
    fillStroke(ctx, mix(pal.bone, pal.land, 0.55), rgba(pal.gold, 0.7), 1);
    ctx.beginPath();
    ctx.moveTo(-20, -26);
    ctx.lineTo(0, -46);
    ctx.lineTo(20, -26);
    ctx.closePath();
    fillStroke(ctx, mix(pal.blood, pal.ink, 0.25), pal.gold, 1);
    ctx.fillStyle = rgba(pal.gold, 0.8);
    ctx.fillRect(-3, -16, 6, 8);
    if (i === 2) {
      ctx.strokeStyle = rgba(pal.haze, 0.35);
      ctx.beginPath();
      ctx.moveTo(8, -46);
      ctx.quadraticCurveTo(16 + Math.sin(time) * 4, -62, 10, -74);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCastle(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.rect(-70, -70, 140, 70);
  fillStroke(ctx, mix(pal.landFar, pal.ink, 0.3), pal.gold, 1.3);
  for (let i = -64; i <= 64; i += 16) {
    ctx.fillStyle = mix(pal.landFar, pal.ink, 0.3);
    ctx.fillRect(i, -84, 8, 16);
    ctx.strokeStyle = pal.gold;
    ctx.strokeRect(i, -84, 8, 16);
  }
  ctx.beginPath();
  ctx.rect(36, -120, 28, 120);
  fillStroke(ctx, mix(pal.ink, pal.land, 0.35), pal.gold, 1.2);
  ctx.fillStyle = pal.cloth;
  const wave = 0;
  ctx.beginPath();
  ctx.moveTo(40, -100);
  ctx.quadraticCurveTo(58, -90 + wave, 40, -78);
  ctx.fill();
  ctx.restore();
}

function drawRuins(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(s, s);
  ctx.fillStyle = mix(pal.land, pal.bone, 0.2);
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-34, -80, 12, 80);
  ctx.strokeRect(-34, -80, 12, 80);
  ctx.fillRect(18, -54, 12, 54);
  ctx.strokeRect(18, -54, 12, 54);
  ctx.beginPath();
  ctx.moveTo(-28, -80);
  ctx.quadraticCurveTo(0, -110, 24, -54);
  ctx.stroke();
  ctx.restore();
}

function drawForest(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette, seed: number) {
  for (let i = 0; i < 7; i++) {
    drawTree(ctx, x + (i - 3) * 22, gy, 0.7 + unit(seed, i) * 0.5, pal, unit(seed, i + 3) > 0.72);
  }
}

function drawRiver(ctx: CanvasRenderingContext2D, w: number, gy: number, pal: Palette, time: number) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, gy - 18);
  ctx.bezierCurveTo(w * 0.3, gy - 36, w * 0.6, gy + 6, w, gy - 20);
  ctx.lineTo(w, gy + 8);
  ctx.bezierCurveTo(w * 0.55, gy + 20, w * 0.25, gy - 4, 0, gy + 6);
  ctx.closePath();
  ctx.fillStyle = rgba(pal.water, 0.85);
  ctx.fill();
  ctx.strokeStyle = rgba(pal.gold, 0.35);
  ctx.beginPath();
  const y = gy - 8 + Math.sin(time) * 2;
  ctx.moveTo(20, y);
  ctx.bezierCurveTo(w * 0.4, y - 6, w * 0.6, y + 4, w - 20, y);
  ctx.stroke();
  ctx.restore();
}

function drawRoad(ctx: CanvasRenderingContext2D, w: number, h: number, gy: number, pal: Palette) {
  ctx.beginPath();
  ctx.moveTo(w * 0.46, gy - 50);
  ctx.lineTo(w * 0.54, gy - 50);
  ctx.lineTo(w * 0.78, h);
  ctx.lineTo(w * 0.22, h);
  ctx.closePath();
  ctx.fillStyle = rgba(mix(pal.bone, pal.land, 0.45), 0.55);
  ctx.fill();
}

function drawGraveyard(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette) {
  for (let i = 0; i < 6; i++) {
    const gx = x + (i - 2.5) * 18;
    ctx.strokeStyle = rgba(pal.bone, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy - 18 - (i % 2) * 6);
    ctx.moveTo(gx - 5, gy - 12);
    ctx.lineTo(gx + 5, gy - 12);
    ctx.stroke();
  }
}

function drawCamp(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette, time: number) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(0, -36);
  ctx.lineTo(28, 0);
  ctx.closePath();
  fillStroke(ctx, mix(pal.cloth, pal.ink, 0.2), pal.gold, 1.2);
  const flick = 0.7 + Math.sin(time * 9) * 0.3;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(42, -18 * flick);
  ctx.lineTo(50, 0);
  ctx.fillStyle = rgba(pal.fire, 0.9);
  ctx.fill();
  ctx.restore();
}

function drawCity(ctx: CanvasRenderingContext2D, x: number, gy: number, s: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(s, s);
  const blocks = [-70, -40, -10, 16, 40];
  blocks.forEach((bx, i) => {
    const bh = 40 + (i % 3) * 24;
    ctx.fillStyle = mix(pal.landFar, pal.ink, 0.2 + i * 0.05);
    ctx.fillRect(bx, -bh, 26, bh);
    ctx.strokeStyle = rgba(pal.gold, 0.6);
    ctx.strokeRect(bx, -bh, 26, bh);
    for (let y = -bh + 8; y < -8; y += 12) {
      ctx.fillStyle = rgba(pal.gold, 0.75);
      ctx.fillRect(bx + 6, y, 4, 5);
      ctx.fillRect(bx + 16, y, 4, 5);
    }
  });
  ctx.restore();
}

function drawBridge(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.strokeStyle = pal.gold;
  ctx.fillStyle = mix(pal.land, pal.ink, 0.2);
  ctx.lineWidth = 1.4;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 36 - 16, 0);
    ctx.quadraticCurveTo(i * 36, -22, i * 36 + 16, 0);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillRect(-70, -8, 140, 8);
  ctx.strokeRect(-70, -8, 140, 8);
  ctx.restore();
}

function drawChapel(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette) {
  drawCathedral(ctx, x, gy, 0.55, pal, 0);
}

function drawField(ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette, time: number) {
  ctx.strokeStyle = rgba(pal.gold, 0.45);
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const sx = x + (i - 4) * 10;
    const lean = Math.sin(time * 1.2 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(sx, gy);
    ctx.quadraticCurveTo(sx + lean, gy - 12, sx + lean * 1.4, gy - 22);
    ctx.stroke();
  }
}

const DRAW_ARCH: Record<Architecture, (ctx: CanvasRenderingContext2D, x: number, gy: number, pal: Palette, seed: number, time: number, w: number, h: number) => void> = {
  cathedral: (ctx, x, gy, pal, _s, time) => drawCathedral(ctx, x, gy, 1, pal, time),
  village: (ctx, x, gy, pal, seed, time) => drawVillage(ctx, x, gy, 1, pal, seed, time),
  ruins: (ctx, x, gy, pal) => drawRuins(ctx, x, gy, 1, pal),
  forest: (ctx, x, gy, pal, seed) => drawForest(ctx, x, gy, pal, seed),
  river: (ctx, _x, gy, pal, _seed, time, w) => drawRiver(ctx, w, gy, pal, time),
  road: (ctx, _x, gy, pal, _s, _t, w, h) => drawRoad(ctx, w, h, gy, pal),
  castle: (ctx, x, gy, pal) => drawCastle(ctx, x, gy, 1, pal),
  camp: (ctx, x, gy, pal, _s, time) => drawCamp(ctx, x, gy, pal, time),
  chapel: (ctx, x, gy, pal) => drawChapel(ctx, x, gy, pal),
  field: (ctx, x, gy, pal, _s, time) => drawField(ctx, x, gy, pal, time),
  city: (ctx, x, gy, pal) => drawCity(ctx, x, gy, 1, pal),
  bridge: (ctx, x, gy, pal) => drawBridge(ctx, x, gy, pal),
  huts: (ctx, x, gy, pal, seed, time) => drawVillage(ctx, x, gy, 0.72, pal, seed, time),
  graveyard: (ctx, x, gy, pal) => drawGraveyard(ctx, x, gy, pal),
};

const FAR: Architecture[] = ["city", "castle", "cathedral", "forest", "ruins", "chapel"];

function drawArchitecture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  gy: number,
  scene: Scene,
  pal: Palette,
  time: number,
  place: "margins" | "frame",
) {
  const ordered = [...scene.architecture].sort((a, b) => Number(FAR.includes(b)) - Number(FAR.includes(a)));
  ordered.forEach((name, i) => {
    const far = FAR.includes(name);
    const lift = far ? -28 : 6;
    const gyA = gy + lift;
    if (name === "road" || name === "river") {
      DRAW_ARCH[name](ctx, w * 0.5, gy, pal, scene.seed + i * 13, time, w, h);
      return;
    }
    const x = place === "margins"
      ? (i % 2 === 0 ? w * (0.1 + unit(scene.seed, i) * 0.03) : w * (0.9 - unit(scene.seed, i + 2) * 0.03))
      : w * (ordered.length === 1 ? 0.5 : 0.3 + (i / Math.max(1, ordered.length - 1)) * 0.4);
    const sc = place === "margins" ? (far ? 1.28 : 1.05) : far ? 1.15 : 1;
    ctx.save();
    ctx.translate(x, gyA);
    ctx.scale(sc, sc);
    ctx.translate(-x, -gyA);
    DRAW_ARCH[name](ctx, x, gyA, pal, scene.seed + i * 13, time, w, h);
    ctx.restore();
  });
}

function shadow(ctx: CanvasRenderingContext2D, y = 2) {
  ctx.beginPath();
  ctx.ellipse(0, y, 18, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fill();
}

function drawKnight(ctx: CanvasRenderingContext2D, actor: Actor, pal: Palette, time: number) {
  const swing = actor.action === "strike" ? -1.1 + Math.sin(time * 3) * 0.15 : -0.3;
  const step = actor.action === "walk" ? Math.sin(time * 3 + actor.x * 8) * 6 : 0;
  shadow(ctx);
  ctx.fillStyle = pal.ink;
  ctx.fillRect(-8, -46 + step, 5, 22);
  ctx.fillRect(3, -46 - step, 5, 22);
  ctx.beginPath();
  ctx.moveTo(-16, -78);
  ctx.lineTo(14, -70);
  ctx.lineTo(10, -40);
  ctx.lineTo(-12, -44);
  ctx.closePath();
  fillStroke(ctx, mix(pal.bone, pal.landFar, 0.35), pal.gold, 1.3);
  ctx.beginPath();
  ctx.moveTo(-8, -70);
  ctx.quadraticCurveTo(-26 - Math.sin(time * 1.6) * 6, -40, -8, -28);
  ctx.lineTo(-4, -48);
  ctx.fillStyle = pal.cloth;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, -88, 9, 0, Math.PI * 2);
  fillStroke(ctx, pal.landFar, pal.gold, 1.2);
  ctx.beginPath();
  ctx.moveTo(-4, -88);
  ctx.lineTo(6, -88);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-16, -58, 8, 0, Math.PI * 2);
  fillStroke(ctx, pal.cloth, pal.gold, 1.2);
  ctx.beginPath();
  ctx.moveTo(-16, -66);
  ctx.lineTo(-16, -50);
  ctx.moveTo(-22, -58);
  ctx.lineTo(-10, -58);
  ctx.strokeStyle = pal.gold;
  ctx.stroke();
  ctx.save();
  ctx.translate(12, -68);
  ctx.rotate(swing);
  ctx.fillStyle = pal.bone;
  ctx.fillRect(0, -2, 34, 3);
  ctx.fillStyle = pal.gold;
  ctx.fillRect(30, -8, 3, 14);
  ctx.restore();
}

function drawChild(ctx: CanvasRenderingContext2D, pal: Palette, time: number, halo: boolean) {
  const bob = Math.sin(time * 2) * 1.5;
  shadow(ctx);
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.lineTo(0, -36 + bob);
  ctx.lineTo(12, -8);
  ctx.closePath();
  fillStroke(ctx, pal.bone, pal.gold, 1.2);
  ctx.beginPath();
  ctx.arc(1, -46 + bob, 7, 0, Math.PI * 2);
  fillStroke(ctx, mix(pal.bone, "#e7b199", 0.25), pal.gold, 1);
  if (halo) {
    ctx.beginPath();
    ctx.ellipse(1, -56 + bob, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pal.gold, 0.85);
    ctx.stroke();
  }
}

function drawRobe(ctx: CanvasRenderingContext2D, pal: Palette, fill: string, time: number) {
  const hem = Math.sin(time * 1.3) * 2;
  shadow(ctx);
  ctx.beginPath();
  ctx.moveTo(-14, -8 + hem);
  ctx.quadraticCurveTo(-16, -40, 0, -62);
  ctx.quadraticCurveTo(16, -40, 14, -8 - hem);
  ctx.closePath();
  fillStroke(ctx, fill, pal.gold, 1.2);
  ctx.beginPath();
  ctx.arc(0, -70, 7, 0, Math.PI * 2);
  fillStroke(ctx, mix(pal.bone, "#e7b199", 0.2), pal.gold, 1);
}

function drawMonk(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  drawRobe(ctx, pal, mix(pal.ink, pal.land, 0.2), time);
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.arc(0, -74, 8, Math.PI, 0);
  ctx.fill();
}

function drawPriest(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  drawRobe(ctx, pal, mix(pal.bone, pal.gold, 0.15), time);
  ctx.beginPath();
  ctx.moveTo(-6, -78);
  ctx.lineTo(0, -92);
  ctx.lineTo(6, -78);
  ctx.fillStyle = pal.gold;
  ctx.fill();
}

function drawWoman(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  drawRobe(ctx, pal, mix(pal.cloth, pal.ink, 0.15), time);
  ctx.fillStyle = pal.bone;
  ctx.fillRect(-8, -80, 16, 6);
}

function drawPeasant(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  drawRobe(ctx, pal, mix(pal.landFar, pal.cloth, 0.4), time);
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, -40);
  ctx.lineTo(18, -8 + Math.sin(time * 2) * 2);
  ctx.stroke();
}

function drawAngel(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  const flap = Math.sin(time * 1.5) * 6;
  ctx.save();
  ctx.translate(0, flap * 0.2);
  ctx.beginPath();
  ctx.moveTo(-8, -40);
  ctx.quadraticCurveTo(-40, -70 - flap, -18, -24);
  ctx.quadraticCurveTo(-20, -50, -6, -48);
  ctx.fillStyle = rgba(pal.gold, 0.85);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -40);
  ctx.quadraticCurveTo(40, -70 + flap, 18, -24);
  ctx.quadraticCurveTo(20, -50, 6, -48);
  ctx.fill();
  ctx.strokeStyle = rgba(pal.bone, 0.8);
  ctx.stroke();
  drawRobe(ctx, pal, pal.bone, time);
  ctx.beginPath();
  ctx.ellipse(0, -84, 10, 3.4, 0, 0, Math.PI * 2);
  ctx.strokeStyle = pal.gold;
  ctx.stroke();
  ctx.restore();
}

function drawDemon(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  ctx.beginPath();
  ctx.moveTo(-6, -50);
  ctx.quadraticCurveTo(-36, -30 + Math.sin(time * 2) * 6, -10, -16);
  ctx.fillStyle = rgba(pal.ink, 0.85);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -48);
  ctx.quadraticCurveTo(34, -24, 12, -14);
  ctx.fill();
  drawRobe(ctx, pal, mix(pal.ink, pal.blood, 0.35), time);
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, -74);
  ctx.lineTo(-12, -90);
  ctx.moveTo(6, -74);
  ctx.lineTo(14, -88);
  ctx.stroke();
  ctx.fillStyle = pal.fire;
  ctx.beginPath();
  ctx.arc(-3, -70, 1.3, 0, Math.PI * 2);
  ctx.arc(4, -70, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawHorse(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  const step = Math.sin(time * 4) * 4;
  shadow(ctx, 4);
  ctx.beginPath();
  ctx.ellipse(0, -28, 26, 12, 0, 0, Math.PI * 2);
  fillStroke(ctx, mix(pal.landFar, pal.ink, 0.3), pal.gold, 1.2);
  ctx.beginPath();
  ctx.moveTo(18, -32);
  ctx.quadraticCurveTo(34, -48, 30, -58);
  ctx.lineTo(22, -50);
  ctx.quadraticCurveTo(24, -40, 16, -34);
  ctx.fillStyle = mix(pal.landFar, pal.ink, 0.3);
  ctx.fill();
  ctx.strokeStyle = pal.gold;
  ctx.stroke();
  for (const [lx, ph] of [[-14, 0], [-4, 1], [8, 0.4], [16, 1.3]] as const) {
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, -18);
    ctx.lineTo(lx + Math.sin(time * 4 + ph) * 3, step * (ph > 1 ? -1 : 1));
    ctx.stroke();
  }
}

function drawCrowd(ctx: CanvasRenderingContext2D, pal: Palette) {
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate((i - 2.5) * 12, 0);
    ctx.scale(0.55, 0.7 + (i % 2) * 0.08);
    drawPeasant(ctx, pal, i);
    ctx.restore();
  }
}

function drawCorpse(ctx: CanvasRenderingContext2D, pal: Palette) {
  shadow(ctx, 6);
  ctx.beginPath();
  ctx.rect(-28, -16, 56, 12);
  fillStroke(ctx, mix(pal.bone, pal.land, 0.4), pal.gold, 1);
  ctx.beginPath();
  ctx.arc(-16, -2, 6, 0, Math.PI * 2);
  ctx.arc(16, -2, 6, 0, Math.PI * 2);
  ctx.fillStyle = pal.ink;
  ctx.fill();
  ctx.fillStyle = rgba(pal.cloth, 0.8);
  ctx.beginPath();
  ctx.moveTo(-18, -16);
  ctx.quadraticCurveTo(0, -28, 20, -16);
  ctx.fill();
}

function drawKing(ctx: CanvasRenderingContext2D, pal: Palette, time: number) {
  drawRobe(ctx, pal, pal.cloth, time);
  ctx.beginPath();
  ctx.moveTo(-8, -76);
  ctx.lineTo(-4, -88);
  ctx.lineTo(0, -76);
  ctx.lineTo(4, -88);
  ctx.lineTo(8, -76);
  ctx.fillStyle = pal.gold;
  ctx.fill();
}

const FIGURES: Record<FigureKind, (ctx: CanvasRenderingContext2D, actor: Actor, pal: Palette, time: number, mood: Scene["mood"]) => void> = {
  knight: (ctx, actor, pal, time) => drawKnight(ctx, actor, pal, time),
  child: (ctx, _a, pal, time, mood) => drawChild(ctx, pal, time, mood === "sacred" || mood === "tender"),
  monk: (ctx, _a, pal, time) => drawMonk(ctx, pal, time),
  peasant: (ctx, _a, pal, time) => drawPeasant(ctx, pal, time),
  woman: (ctx, _a, pal, time) => drawWoman(ctx, pal, time),
  angel: (ctx, _a, pal, time) => drawAngel(ctx, pal, time),
  demon: (ctx, _a, pal, time) => drawDemon(ctx, pal, time),
  horse: (ctx, _a, pal, time) => drawHorse(ctx, pal, time),
  crowd: (ctx, _a, pal) => drawCrowd(ctx, pal),
  corpse: (ctx, _a, pal) => drawCorpse(ctx, pal),
  priest: (ctx, _a, pal, time) => drawPriest(ctx, pal, time),
  king: (ctx, _a, pal, time) => drawKing(ctx, pal, time),
};

function drawFigures(
  ctx: CanvasRenderingContext2D,
  w: number,
  gy: number,
  actors: Actor[],
  pal: Palette,
  time: number,
  scene: Scene,
  place: "margins" | "frame",
) {
  const sorted = [...actors].sort((a, b) => b.depth - a.depth);
  sorted.forEach((actor, index) => {
    const depthScale = 1 - actor.depth * 0.45;
    const px = place === "frame"
      ? actor.x * w
      : marginX(index, sorted.length, w, actor.x);
    const py = gy - actor.depth * 36;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(actor.flip ? -1 : 1, 1);
    const sc = (place === "margins" ? 1.55 : 1.35) * actor.scale * depthScale;
    ctx.scale(sc, sc);
    ctx.globalAlpha = 0.78 + (1 - actor.depth) * 0.22;
    if (actor.action === "kneel") ctx.translate(0, 16);
    if (actor.action === "fall") ctx.rotate(0.9);
    FIGURES[actor.kind](ctx, actor, pal, time + (actor.action === "speak" ? 0 : 0), scene.mood);
    if (actor.action === "speak") {
      ctx.beginPath();
      ctx.arc(16, -78, 2 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(pal.gold, 0.7);
      ctx.fill();
    }
    ctx.restore();
  });
}

function marginX(index: number, count: number, w: number, x: number): number {
  if (count === 1) return w * (x < 0.5 ? 0.16 : 0.84);
  const side = index % 2 === 0 ? -1 : 1;
  const slot = Math.floor(index / 2);
  const inset = 0.12 + slot * 0.1;
  return side < 0 ? w * inset : w * (1 - inset);
}

export function createParticles(scene: Scene): Particle[] {
  const rng = mulberry32(scene.seed ^ 0x9e3779b9);
  const kind = scene.weather === "rain" || scene.weather === "storm"
    ? "rain"
    : scene.weather === "snow"
      ? "snow"
      : scene.weather === "embers" || scene.weather === "smoke"
        ? "ember"
        : scene.weather === "spores"
          ? "spore"
          : scene.weather === "clear"
            ? "ash"
            : "ash";
  const count = scene.weather === "storm" ? 120 : scene.weather === "clear" ? 24 : 70;
  const parts: Particle[] = [];
  for (let i = 0; i < count; i++) {
    parts.push({
      x: rng(),
      y: rng(),
      vx: (rng() - 0.5) * 0.04,
      vy: kind === "rain" ? 0.35 + rng() * 0.4 : kind === "ember" ? -0.08 - rng() * 0.06 : 0.03 + rng() * 0.05,
      r: kind === "rain" ? 8 + rng() * 10 : 1.2 + rng() * 2.4,
      a: 0.15 + rng() * 0.45,
      kind: scene.weather === "mist" || scene.weather === "fog" || scene.weather === "smoke" ? (i < 8 ? "mist" : kind) : kind,
    });
  }
  return parts;
}

export function stepParticles(parts: Particle[], dt: number, scene: Scene) {
  const wind = scene.weather === "storm" ? 0.12 : 0.03;
  for (const p of parts) {
    p.x += (p.vx + wind) * dt * 60;
    p.y += p.vy * dt * 60;
    if (p.y > 1.05) p.y = -0.05;
    if (p.y < -0.08) p.y = 1.02;
    if (p.x > 1.08) p.x = -0.05;
    if (p.x < -0.08) p.x = 1.05;
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, w: number, h: number, parts: Particle[], pal: Palette) {
  for (const p of parts) {
    const x = p.x * w;
    const y = p.y * h;
    if (p.kind === "mist") {
      const g = ctx.createRadialGradient(x, y, 4, x, y, 80);
      g.addColorStop(0, rgba(pal.haze, 0.09));
      g.addColorStop(1, rgba(pal.haze, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 80, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.strokeStyle = p.kind === "rain" ? rgba(pal.haze, 0.35) : "transparent";
    ctx.fillStyle = p.kind === "ember"
      ? rgba(pal.fire, p.a)
      : p.kind === "spore"
        ? rgba(mix(pal.haze, "#8a9a70", 0.4), p.a * 0.7)
        : p.kind === "snow"
          ? rgba(pal.bone, p.a)
          : rgba(pal.haze, p.a * 0.8);
    if (p.kind === "rain") {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + p.r);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSparks(ctx: CanvasRenderingContext2D, w: number, h: number, pal: Palette, time: number) {
  const cx = w * 0.5;
  const cy = h * 0.62;
  for (let i = 0; i < 16; i++) {
    const ang = unit(7, i) * Math.PI * 2 + time;
    const dist = 10 + ((time * 40 + i * 13) % 70);
    ctx.strokeStyle = rgba(i % 2 ? pal.gold : pal.fire, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.6);
    ctx.lineTo(cx + Math.cos(ang) * (dist + 10), cy + Math.sin(ang) * (dist + 10) * 0.6);
    ctx.stroke();
  }
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.15, w / 2, h * 0.5, w * 0.72);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawCorners(ctx: CanvasRenderingContext2D, w: number, h: number, pal: Palette, time: number) {
  ctx.strokeStyle = rgba(pal.gold, 0.35 + Math.sin(time * 0.8) * 0.08);
  ctx.lineWidth = 1.2;
  const corners = [[18, 18, 1, 1], [w - 18, 18, -1, 1], [18, h - 18, 1, -1], [w - 18, h - 18, -1, -1]];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * 28);
    ctx.quadraticCurveTo(x, y, x + sx * 28, y);
    ctx.moveTo(x + sx * 8, y + sy * 8);
    ctx.arc(x + sx * 8, y + sy * 8, 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: StyleGuide,
  scene: Scene,
  camera: Camera,
  time: number,
  particles: Particle[],
  actors: Actor[] | undefined,
  sparks: number,
  place: "margins" | "frame",
  clear = true,
) {
  const pal = style.palette;
  if (clear) ctx.clearRect(0, 0, w, h);
  drawSky(ctx, w, h, style, scene, time);
  ctx.save();
  ctx.translate(w / 2 + camera.x + camera.shake, h / 2 + camera.y + camera.shake * 0.4);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-w / 2, -h / 2);
  const gy = h * 0.74;
  drawHills(ctx, w, gy, pal, scene.seed);
  drawArchitecture(ctx, w, h, gy, scene, pal, time, place);
  drawGround(ctx, w, h, gy, pal);
  if (scene.light === "candle" || scene.light === "chapel" || scene.light === "ember") {
    const flick = 0.04 + Math.sin(time * 7) * 0.015;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.7, 10, w * 0.5, h * 0.62, w * 0.4);
    g.addColorStop(0, rgba(pal.fire, flick + 0.05));
    g.addColorStop(1, rgba(pal.fire, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  drawFigures(ctx, w, gy + 6, actors ?? scene.figures, pal, time, scene, place);
  for (let i = 0; i < 3; i++) {
    const bx = ((unit(scene.seed, 30 + i) * w + time * (18 + i * 8)) % (w + 40)) - 20;
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.moveTo(bx, h * 0.2);
    ctx.lineTo(bx - 8, h * 0.2 + 2);
    ctx.lineTo(bx - 2, h * 0.2 + 1);
    ctx.fill();
  }
  ctx.restore();
  drawParticles(ctx, w, h, particles, pal);
  if (sparks > 0) drawSparks(ctx, w, h, pal, time);
  drawVignette(ctx, w, h);
  if (place === "frame") drawCorners(ctx, w, h, pal, time);
}

export function driftCamera(time: number): Camera {
  return { x: Math.sin(time * 0.07) * 12, y: Math.cos(time * 0.05) * 4, zoom: 1.04, shake: 0 };
}

export function frameAt(scene: Scene, time: number): { camera: Camera; actors: Actor[]; caption: string; sparks: number } {
  const piece = scene.setpiece;
  if (!piece) {
    return { camera: driftCamera(time), actors: scene.figures, caption: scene.caption, sparks: 0 };
  }
  const dur = piece.type === "battle" ? 18 : 15;
  const u = (time % dur) / dur;
  const lines = piece.lines.filter(Boolean);
  const caption = lines.length ? lines[Math.min(lines.length - 1, Math.floor(u * lines.length))] : scene.caption;
  if (piece.type === "dialogue") {
    const speaker = lines.length > 1 ? Math.min(1, Math.floor(u * lines.length) % 2) : u < 0.5 ? 0 : 1;
    const base = scene.figures.filter((figure) => figure.kind !== "crowd").slice(0, 2);
    const actors: Actor[] = [
      base[0] ?? { kind: "knight", x: 0.34, depth: 0.1, scale: 1, flip: false, action: "speak" },
      base[1] ?? { kind: base[0]?.kind === "child" ? "monk" : "child", x: 0.66, depth: 0.1, scale: 0.9, flip: true, action: "idle" },
    ];
    const staged = actors.map((actor, i) => ({
      ...actor,
      x: i === 0 ? 0.33 : 0.67,
      depth: 0.06,
      flip: i === 1,
      action: i === speaker ? "speak" as const : "idle" as const,
    }));
    return {
      camera: { x: speaker === 0 ? -28 : 26, y: 18, zoom: 1.14 + Math.sin(u * Math.PI) * 0.06, shake: 0 },
      actors: staged,
      caption,
      sparks: 0,
    };
  }
  const foe: FigureKind = scene.figures.some((figure) => figure.kind === "demon") ? "demon" : "knight";
  const actors: Actor[] = [
    { kind: "crowd", x: 0.2, depth: 0.7, scale: 0.9, flip: false, action: "walk" },
    { kind: "crowd", x: 0.8, depth: 0.72, scale: 0.86, flip: true, action: "walk" },
    { kind: "knight", x: 0.36 + Math.min(u, 0.45) * 0.16, depth: 0.08, scale: 1.12, flip: false, action: u > 0.4 && u < 0.76 ? "strike" : "walk" },
    { kind: foe, x: 0.66 - Math.min(u, 0.45) * 0.12, depth: 0.1, scale: 1.1, flip: true, action: u > 0.8 ? "fall" : u > 0.42 ? "strike" : "walk" },
  ];
  const clash = u > 0.4 && u < 0.74;
  return {
    camera: {
      x: -36 + u * 64,
      y: 20,
      zoom: 1.04 + Math.min(u, 0.7) * 0.26,
      shake: clash ? Math.sin(time * 34) * 5 * piece.intensity : 0,
    },
    actors,
    caption,
    sparks: clash ? 1 : 0,
  };
}
