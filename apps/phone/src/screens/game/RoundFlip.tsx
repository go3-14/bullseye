import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BigCard } from "@/table/BigCard";
import { Count } from "@/table/Count";
import { PlayerMark } from "@/table/PlayerMark";
import { TargetHeader } from "@/table/TargetHeader";
import { useFlip } from "@/table/useFlip";
import { posterAt } from "@/game/mdblist";
import { METRICS, kindOf } from "@/game/metrics";
import { pickValue, pname, slots } from "@/game/rules";
import type { Game, Round } from "@/game/types";
import { gapLine, gridColumns, runningTotal } from "./labels";
import { roundFlipKey, seat } from "./shared";

/** How long the finished grid stays up before the result. */
const HOLD_MS = 900;
/** Beyond this many players the grid scrolls instead of fitting the screen. */
const FITS = 8;

/**
 * The group reveal: step k turns every player's k-th card at once. Tap anywhere on the grid to turn
 * them, tap again for the next card. Totals climb as cards turn; the last card shows how far each
 * player is from the target. Nothing says who won until the flip is done.
 */
export function RoundFlip({ g, r, onDone }: { g: Game; r: Round; onDone: () => void }) {
  const flip = useFlip(roundFlipKey(g, r), g.n);
  const kind = kindOf(g);
  const metric = METRICS[r.stat];
  const unit = kind === "cricket" ? (r.stat === "runs" ? "runs" : "wickets") : undefined;
  const cols = gridColumns(r.order.length);
  const rows = Math.ceil(r.order.length / cols);

  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!flip.done) return;
    const t = setTimeout(() => done.current(), HOLD_MS);
    return () => clearTimeout(t);
  }, [flip.done]);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <TargetHeader r={r} />
      {/* The grid takes the height the screen leaves, and its rows fit it. The tap area is inside, so a long grid still scrolls. */}
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-y-auto">
        <div className={cn("relative grid gap-x-3 gap-y-4", r.order.length <= FITS && "h-full")}
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            ...(r.order.length <= FITS ? { gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` } : { gridAutoRows: "11rem" }),
          }}>
          {r.order.map((pid) => {
            const picks = slots(r, pid);
            const card = picks[flip.card];
            const total = runningTotal(picks, flip.turned);
            return (
              <div key={pid} className="flex min-h-0 flex-col justify-center gap-1.5">
                <div key={flip.card} className="deal relative mx-auto w-full min-h-0" style={{ aspectRatio: "5 / 7", maxHeight: "calc(100% - 3.25rem)" }}>
                  {card && (
                    <BigCard name={card.name} kind={kind} note={kind === "movies" ? card.info : null}
                      poster={kind === "movies" ? posterAt(card.poster, "w342") ?? undefined : undefined}
                      value={pickValue(card) != null ? metric.format(pickValue(card)!) : undefined} unit={unit}
                      up={flip.up} tapped={flip.tapped} />
                  )}
                </div>
                <div className="min-w-0 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <PlayerMark index={seat(g, pid)} className="h-3.5" />
                    <span className="truncate text-sm font-semibold">{pname(g, pid)}</span>
                  </div>
                  <p className="font-tall text-xl leading-none font-bold tabular-nums">
                    {flip.tense
                      ? gapLine(r.target, total, metric.format)
                      : <Count n={total} format={metric.format} />}
                  </p>
                </div>
              </div>
            );
          })}
        {!flip.done && (
          <button type="button" className="absolute inset-0 z-10 cursor-pointer rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label={flip.up ? "Next card" : "Turn them over"} onClick={flip.tap} />
        )}
        </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">{flip.done ? "All in" : `Pick ${flip.card + 1} of ${g.n}`}</p>
        {!flip.done && (
          <Button variant="outline" className="h-11 rounded-xl px-5" onClick={flip.skip}>Skip</Button>
        )}
      </div>
    </div>
  );
}

