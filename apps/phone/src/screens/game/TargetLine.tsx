import { Flag } from "lucide-react";
import type { ResultRow } from "@/game/rules";
import { targetLine } from "@/game/targetLine";
import type { Game } from "@/game/types";
import { PlayerMark } from "@/table/PlayerMark";
import { cn } from "@/lib/utils";
import { seat } from "./shared";

const LANE = 34;

/**
 * Everyone's total running towards the flag. A picture of the rows below it, so hidden from
 * screen readers. `run` plays the race; it is skipped when the phone asks for less motion.
 */
export function TargetLine({ g, rows, run }: { g: Game; rows: ResultRow[]; run?: boolean }) {
  const markers = targetLine(rows);
  const lanes = Math.max(...markers.map((m) => m.lane)) + 1;
  return (
    <div aria-hidden className="pt-1">
      <div className="relative mx-4" style={{ height: lanes * LANE + 28 }}>
        <div className="bg-border absolute inset-x-0 bottom-1 h-1 rounded-full" />
        <div className="bg-foreground absolute bottom-1 left-1/2 w-0.5 -translate-x-1/2" style={{ height: lanes * LANE + 8 }} />
        <Flag className="fill-win text-foreground absolute top-0 left-1/2 size-5 -translate-x-[3px]" />
        {markers.map(({ row, at, lane }) => (
          <div key={row.pid} className={cn("absolute -translate-x-1/2", run && "motion-safe:animate-run", row.win && "z-10")}
            style={{ left: `${at}%`, bottom: 10 + lane * LANE }}>
            <PlayerMark index={seat(g, row.pid)}
              className={cn("block h-7 w-3", row.win && "ring-win ring-2 ring-offset-2 ring-offset-background", row.win && run && "motion-safe:animate-light")} />
          </div>
        ))}
      </div>
      <div className="text-muted-foreground flex justify-between text-xs">
        <span>Under</span>
        <span>Over</span>
      </div>
    </div>
  );
}
