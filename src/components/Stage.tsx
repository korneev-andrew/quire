"use client";

import { useEffect, useRef } from "react";
import { coverScene, coverStyle } from "@/lib/direct";
import { createParticles, drawWorld, driftCamera, stepParticles, type Particle } from "@/lib/paint";
import type { Scene, StyleGuide } from "@/lib/types";

export function Stage({
  scene,
  style,
  testId = "art-canvas",
}: {
  scene: Scene | null;
  style: StyleGuide | null;
  testId?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let parts: Particle[] = [];
    let partKey = "";
    let shown: Scene | null = null;
    let fade: { scene: Scene; until: number } | null = null;
    let last = performance.now();
    let raf = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = (reduced ? now * 0.2 : now) / 1000;
      const liveStyle = style ?? coverStyle();
      const live = scene ?? { ...coverScene(), light: liveStyle.lighting, weather: liveStyle.weatherBias };
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const key = `${live.pageIndex}:${live.seed}:${live.weather}`;
      if (key !== partKey) {
        if (shown && shown.pageIndex !== live.pageIndex) fade = { scene: shown, until: now + 900 };
        parts = createParticles(live);
        partKey = key;
        shown = live;
      }
      stepParticles(parts, reduced ? dt * 0.25 : dt, live);
      const fading = fade && now < fade.until ? fade : null;
      if (!fading) {
        drawWorld(ctx, w, h, liveStyle, live, driftCamera(time), time, parts, live.figures, 0, "margins");
      } else {
        const t = 1 - (fading.until - now) / 900;
        drawWorld(ctx, w, h, liveStyle, fading.scene, driftCamera(time), time, parts, fading.scene.figures, 0, "margins");
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, t));
        drawWorld(ctx, w, h, liveStyle, live, driftCamera(time), time, parts, live.figures, 0, "margins", false);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [scene, style]);

  return <canvas ref={ref} className="stage" data-testid={testId} aria-hidden />;
}
