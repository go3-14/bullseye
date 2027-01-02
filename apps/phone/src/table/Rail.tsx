import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Cards side by side: one in the middle, swipe for the others, with dots underneath.
 * Moves to `focus` whenever it changes. `filled` marks the dots of cards already picked.
 */
export function Rail({ items, focus, filled, label }: { items: { key: string; node: ReactNode }[]; focus: number; filled: boolean[]; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(focus);
  const show = (i: number, smooth = true) => {
    const r = rail.current, stop = r?.children[i] as HTMLElement | undefined;
    if (!r || !stop) return;
    // Hidden pages don't run smooth scrolling, which would leave the wrong card in the middle.
    const still = !smooth || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches;
    r.scrollTo({ left: stop.offsetLeft - (r.clientWidth - stop.clientWidth) / 2, behavior: still ? "auto" : "smooth" });
  };
  const first = useRef(true);
  useEffect(() => { show(focus, !first.current); first.current = false; }, [focus]);
  const onScroll = () => {
    const r = rail.current;
    if (!r) return;
    const mid = r.scrollLeft + r.clientWidth / 2;
    const away = [...r.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).clientWidth / 2 - mid));
    setAt(away.indexOf(Math.min(...away)));
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={rail} onScroll={onScroll} role="group" aria-label={label} className="rail">
        {items.map(({ key, node }, i) => <div key={key} className={cn("rail-stop", at === i && "is-at")}>{node}</div>)}
      </div>
      {items.length > 1 && (
        <div className="flex justify-center">
          {items.map(({ key }, i) => (
            <button key={key} type="button" aria-label={`Card ${i + 1} of ${items.length}`} aria-current={at === i} onClick={() => show(i)} className="rail-dot">
              <i className={cn(filled[i] && "is-filled")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
