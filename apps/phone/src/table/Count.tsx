import { useEffect, useRef, useState } from "react";

const MS = 600;

/** A number that counts to its new value instead of jumping. */
export function Count({ n, format }: { n: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(n);
  const now = useRef(n);
  useEffect(() => {
    const from = now.current;
    if (from === n) return;
    const set = (v: number) => { now.current = v; setShown(v); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { set(n); return; }
    const start = performance.now();
    let raf = requestAnimationFrame(function tick() {
      const k = Math.min(1, (performance.now() - start) / MS);
      set(Math.round(from + (n - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [n]);
  return <>{format(shown)}</>;
}
