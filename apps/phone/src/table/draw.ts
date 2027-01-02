import type { GameKind } from "@/game/types";

/** The moving backgrounds: a lamp over a card table, a night cricket ground and a cinema. */
export type SceneKind = "table" | GameKind;
type Ctx = CanvasRenderingContext2D;

const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const TAU = Math.PI * 2;

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
/** A soft cone of light: nested wedges, so the edges fade. */
function beam(c: Ctx, x: number, y: number, dir: number, spread: number, len: number, rgb: string, a: number) {
  for (let i = 1; i <= 7; i++) {
    const s = (spread * i) / 7, g = c.createRadialGradient(x, y, 0, x, y, len);
    g.addColorStop(0, `rgba(${rgb},${a / 3.2})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath(); c.moveTo(x, y);
    c.lineTo(x + Math.cos(dir - s) * len, y + Math.sin(dir - s) * len); c.lineTo(x + Math.cos(dir + s) * len, y + Math.sin(dir + s) * len); c.fill();
  }
}
/** Dust or insects drifting through the light. `inside` says how lit a point is, 0 to 1. */
function motes(c: Ctx, w: number, h: number, t: number, n: number, rgb: string, a: number, inside: (x: number, y: number) => number) {
  for (let i = 0; i < n; i++) {
    const x = ((rnd(i) * w + Math.sin(t * 0.22 + i) * 22 + t * 3 * rnd(i + 9)) % w + w) % w;
    const y = (((rnd(i + 50) * h - t * (3 + 6 * rnd(i + 3))) % h) + h) % h;
    const k = inside(x, y); if (k <= 0) continue;
    c.fillStyle = `rgba(${rgb},${a * k * (0.45 + 0.55 * Math.sin(t * 0.9 + i * 2))})`;
    c.beginPath(); c.arc(x, y, 0.6 + rnd(i + 7) * 1.3, 0, TAU); c.fill();
  }
}
const sky = (c: Ctx, w: number, h: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach(([p, col]) => g.addColorStop(p, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); };

/** Each draws one frame: size, time in seconds, and light from 0 to 1. */
export const DRAW: Record<SceneKind, (c: Ctx, w: number, h: number, t: number, L: number) => void> = {
  table(c, w, h, t, L) {
    sky(c, w, h, [[0, "#0B0A10"], [0.55, "#14121B"], [1, "#0A090E"]]);
    const swing = Math.sin(t * 0.7) * 0.055, cord = h * 0.1, lx = w / 2 + Math.sin(swing) * cord * 3, ly = cord;
    c.save(); c.translate(w / 2, h * 0.63); c.scale(1, 0.42);
    const g = c.createRadialGradient(lx - w / 2, 0, 0, 0, 0, w * 0.78);
    g.addColorStop(0, `rgba(52,82,96,${0.95 * L})`); g.addColorStop(0.7, `rgba(25,41,53,${0.9 * L})`); g.addColorStop(1, "rgba(16,22,30,.5)");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * 0.78, 0, TAU); c.fill(); c.restore();
    c.globalCompositeOperation = "lighter";
    beam(c, lx, ly, Math.PI / 2 - swing * 2.4, 0.62, h * 0.72, "255,205,140", 0.15 * L);
    glow(c, lx, ly + 4, 75, "255,214,150", 0.75 * L);
    motes(c, w, h, t, 60, "255,225,180", 0.6 * L, (x, y) => (y < ly ? 0 : Math.max(0, 1 - Math.abs(x - lx) / ((y - ly) * 0.7 + 1))));
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = "#2b2833"; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(lx, ly - 18); c.stroke();
    c.save(); c.translate(lx, ly); c.rotate(-swing * 2.4); c.fillStyle = "#2A2631"; c.beginPath(); c.moveTo(-10, -20); c.lineTo(10, -20); c.lineTo(36, 3); c.lineTo(-36, 3); c.fill();
    c.fillStyle = "#FFE2AE"; c.beginPath(); c.ellipse(0, 3, 33, 4, 0, 0, TAU); c.fill(); c.restore();
  },
  cricket(c, w, h, t, L) {
    const hz = h * 0.3;
    sky(c, w, h, [[0, "#050A14"], [0.3, "#0C1F2B"], [0.301, "#0F3A2A"], [0.62, "#0A261D"], [1, "#05110E"]]);
    // Mown stripes running to the horizon
    for (let i = -9; i < 9; i += 2) { c.fillStyle = `rgba(150,230,170,${0.06 * L})`; c.beginPath(); c.moveTo(w / 2 + i * w * 0.035, hz); c.lineTo(w / 2 + (i + 1) * w * 0.035, hz); c.lineTo(w / 2 + (i + 1) * w * 0.34, h); c.lineTo(w / 2 + i * w * 0.34, h); c.fill(); }
    c.fillStyle = `rgba(222,200,150,${0.13 * L})`; c.beginPath(); c.moveTo(w * 0.46, hz + h * 0.05); c.lineTo(w * 0.54, hz + h * 0.05); c.lineTo(w * 0.72, h); c.lineTo(w * 0.28, h); c.fill();
    c.strokeStyle = `rgba(255,255,255,${0.3 * L})`; c.lineWidth = 2; c.beginPath(); c.ellipse(w / 2, hz + h * 0.34, w * 0.95, h * 0.32, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    // Stands, with a crowd and camera flashes
    c.fillStyle = "#07101A"; c.beginPath(); c.moveTo(0, hz - h * 0.085); c.quadraticCurveTo(w / 2, hz - h * 0.035, w, hz - h * 0.085); c.lineTo(w, hz + 3); c.lineTo(0, hz + 3); c.fill();
    for (let i = 0; i < 210; i++) {
      const x = rnd(i) * w, e = Math.abs(x / w - 0.5) * 2, top = hz - h * (0.055 + 0.026 * e * e), y = top + rnd(i + 400) * (hz - top);
      c.fillStyle = `rgba(190,215,235,${(0.1 + 0.16 * rnd(i + 90)) * (0.5 + L / 2)})`; c.fillRect(x, y, 1.6, 1.6);
    }
    c.globalCompositeOperation = "lighter";
    for (let k = 0; k < 3; k++) { const b = Math.floor(t * 1.3 + k * 0.37), f = (t * 1.3 + k * 0.37) % 1; if (f < 0.13) glow(c, rnd(b * 3 + k) * w, hz - h * 0.025 * rnd(b + k), 15, "235,245,255", 0.85 * (1 - f / 0.13)); }
    ([[0.1, 1, 0], [0.9, -1, 2]] as const).forEach(([fx, s, ph]) => {
      const x = w * fx, y = 18, dir = Math.PI / 2 - s * (0.5 + Math.sin(t * 0.28 + ph) * 0.13);
      beam(c, x, y, dir, 0.3, h * 0.95, "205,235,255", 0.25 * L); glow(c, x, y, w * 0.32, "215,238,255", 0.5 * L);
      c.fillStyle = "rgba(90,110,125,.55)"; c.fillRect(x - 1.5, y + 14, 3, hz - y - h * 0.06);
      for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) { c.fillStyle = `rgba(240,250,255,${0.25 + 0.75 * L})`; c.beginPath(); c.arc(x + (a - 2) * 8, y + (b - 0.5) * 8, 2.7, 0, TAU); c.fill(); }
    });
    for (let i = 0; i < 3; i++) glow(c, (((t * 7 + i * w * 0.6) % (w * 1.9)) - w * 0.4), hz + h * (0.07 + i * 0.1), w * 0.5, "160,215,200", 0.055 * L);
    motes(c, w, h, t, 42, "225,245,255", 0.55 * L, (x, y) => (y < h * 0.9 ? 0.8 : 0));
    c.globalCompositeOperation = "source-over";
  },
  movies(c, w, h, t, L) {
    sky(c, w, h, [[0, "#0B0508"], [0.5, "#1C0A11"], [1, "#080406"]]);
    // Velvet curtains, breathing slightly
    for (let side = 0; side < 2; side++) for (let i = 0; i < 7; i++) {
      const fw = w * 0.034, x0 = i * fw + Math.sin(t * 0.5 + i * 0.8) * 2.5, x = side ? w - x0 - fw : x0, g = c.createLinearGradient(x, 0, x + fw, 0);
      g.addColorStop(0, "#2A0913"); g.addColorStop(0.45, `rgba(${120 + 45 * L},24,44,${0.95 - i * 0.1})`); g.addColorStop(1, "#1C060D");
      c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + fw + 1, 0); c.lineTo(x + fw + 1, h); c.lineTo(x, h); c.fill();
    }
    const shade = c.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, "rgba(8,4,6,.72)"); shade.addColorStop(0.4, "rgba(8,4,6,.12)"); shade.addColorStop(1, "rgba(8,4,6,.9)"); c.fillStyle = shade; c.fillRect(0, 0, w, h);
    const fl = L * (0.9 + 0.06 * Math.sin(t * 13) + 0.05 * Math.sin(t * 31.7)), px = w * 0.5, py = -h * 0.03;
    c.globalCompositeOperation = "lighter";
    beam(c, px, py, Math.PI / 2 + Math.sin(t * 0.2) * 0.02, 0.43, h * 0.98, "255,222,178", 0.34 * fl);
    for (let i = 0; i < 4; i++) beam(c, px, py, Math.PI / 2 + Math.sin(t * (0.25 + i * 0.13) + i * 2) * 0.3, 0.045, h * 0.9, "255,210,160", 0.16 * fl);
    glow(c, px, py, w * 0.42, "255,232,195", 0.75 * fl);
    motes(c, w, h, t, 120, "255,236,205", 0.85 * L, (x, y) => Math.max(0, 1 - Math.abs(x - px) / (y * 0.46 + 8)));
    c.globalCompositeOperation = "source-over";
    ([[0.91, 0.16, "#14070C"], [0.965, 0.19, "#090306"]] as const).forEach(([y, sw, col], r) => {
      c.fillStyle = col; for (let i = -1; i < 8; i++) { const x = (i + r * 0.5) * w * sw; c.beginPath(); c.roundRect(x + 3, h * y, w * sw - 6, h * 0.2, [16, 16, 0, 0]); c.fill(); }
    });
  },
};

