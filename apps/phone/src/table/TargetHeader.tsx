import type { ReactNode } from "react";
import { METRICS } from "@/game/metrics";
import type { Round } from "@/game/types";

/** The round's target, large, at the top of picking and the reveal. `children` go on the right: a clock, or a total. */
export function TargetHeader({ r, of, children }: { r: Pick<Round, "no" | "stat" | "target">; of?: number; children?: ReactNode }) {
  const metric = METRICS[r.stat];
  return (
    <header className="flex items-start justify-between gap-4 pt-3 [text-shadow:0_1px_10px_rgb(0_0_0/0.8)]">
      <div>
        <p className="text-sm font-semibold">Round {r.no}{of ? ` of ${of}` : ""}</p>
        <p className="font-tall my-1 text-6xl leading-[0.85] font-extrabold tabular-nums"><span className="sr-only">Target </span>{metric.format(r.target)}</p>
        <p className="text-sm font-semibold">{metric.label}</p>
      </div>
      {children && <div className="text-right">{children}</div>}
    </header>
  );
}
