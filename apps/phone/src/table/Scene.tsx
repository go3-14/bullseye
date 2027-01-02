import { useEffect, useRef } from "react";
import { DRAW, type SceneKind } from "./draw";
import { lightLevel } from "./light";

const FRAME_MS = 33;

/** The background behind every screen. It stops while the page is hidden, and stays still when motion is turned off. */
export function Scene({ kind }: { kind: SceneKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, c = el?.getContext("2d");
    if (!el || !c) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, last = 0, light = lightLevel(), w = 0, h = 0;
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      const resized = w !== el.clientWidth || h !== el.clientHeight;
      const settled = Math.abs(light - lightLevel()) < 0.005;
      if (!resized && (ms - last < FRAME_MS || (motion.matches && settled))) return;
      last = ms;
      if (resized) {
        // The scenes are soft light, so full sharpness would only cost battery.
        const dpr = Math.min(1.5, devicePixelRatio || 1);
        w = el.clientWidth; h = el.clientHeight;
        el.width = w * dpr; el.height = h * dpr;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      light = motion.matches ? lightLevel() : light + (lightLevel() - light) * 0.08;
      if (w && h) DRAW[kind](c, w, h, motion.matches ? 4 : ms / 1000 + 4, light);
    };
    // Browsers pause animation frames on hidden pages, so nothing is drawn there.
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kind]);
  return <canvas ref={ref} aria-hidden className="scene" />;
}
