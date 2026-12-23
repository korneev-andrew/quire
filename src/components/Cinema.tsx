"use client";

import { useEffect, useRef, type RefObject } from "react";
import { createParticles, drawWorld, frameAt, stepParticles, type Particle } from "@/lib/paint";
import type { Scene, StyleGuide } from "@/lib/types";

export function Cinema({
  scene,
  style,
  battleLabel = "Battle",
  dialogueLabel = "Dialogue",
}: {
  scene: Scene;
  style: StyleGuide;
  battleLabel?: string;
  dialogueLabel?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const piece = scene.setpiece;
  if (!piece) return null;

  return (
    <figure className="cinema" data-testid="cinema" data-kind={piece.type}>
      <CanvasScene canvasRef={ref} captionRef={captionRef} barRef={barRef} scene={scene} style={style} />
      <figcaption>
        <div className="cinema-kicker">
          <span>{piece.type === "battle" ? battleLabel : dialogueLabel}</span>
          <span className="cinema-track"><span ref={barRef} /></span>
        </div>
        <p ref={captionRef} data-testid="cinema-caption">{scene.caption}</p>
      </figcaption>
    </figure>
  );
}

function CanvasScene({
  canvasRef,
  captionRef,
  barRef,
  scene,
  style,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  captionRef: RefObject<HTMLParagraphElement | null>;
  barRef: RefObject<HTMLSpanElement | null>;
  scene: Scene;
  style: StyleGuide;
}) {
  const started = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    started.current = performance.now();
    const parts: Particle[] = createParticles(scene);
    let last = performance.now();
    let raf = 0;
    let lastCaption = "";
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = (now - started.current) / 1000;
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
      stepParticles(parts, dt, scene);
      const frame = frameAt(scene, time);
      drawWorld(ctx, w, h, style, scene, frame.camera, time, parts, frame.actors, frame.sparks, "frame");
      if (captionRef.current && frame.caption !== lastCaption) {
        captionRef.current.textContent = frame.caption;
        lastCaption = frame.caption;
      }
      const dur = scene.setpiece?.type === "battle" ? 18 : 15;
      if (barRef.current) barRef.current.style.width = `${((time % dur) / dur) * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [barRef, canvasRef, captionRef, scene, style]);

  return <canvas ref={canvasRef} className="cinema-canvas" data-testid="cinema-canvas" />;
}
