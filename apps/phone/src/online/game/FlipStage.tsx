import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { METRICS } from "@/game/metrics";
import { BigCard } from "@/table/BigCard";
import { Count } from "@/table/Count";
import { PlayerMark } from "@/table/PlayerMark";
import { TargetHeader } from "@/table/TargetHeader";
import type { Flip } from "@/table/useFlip";
import type { RoomView, RoundView } from "@cricket/shared";
import { toRound } from "./adapt";
import { rivalLine, rowSlots, toGoText, totalAfter } from "./FlipMath";

/** Space for each rival's row. Closer together in a big room, so everything fits on a small phone. */
const pitchFor = (rivals: number) => (rivals > 5 ? 34 : 40);

/**
 * The reveal while the cards turn: your own card large, and each rival's row beside it. Totals and numbers
 * appear only once their card is turned. `flip.done` moves the rows into closeness order.
 */
export function FlipStage({ room, r, flip, onSkip }: { room: RoomView; r: RoundView; flip: Flip; onSkip: () => void }) {
  const metric = METRICS[r.stat];
  const fmt = metric.format;
  const mine = r.picks[room.you] ?? [];
  const pick = mine[flip.card];
  const myTotal = totalAfter(mine, flip.turned);
  const rivals = r.order.filter((pid) => pid !== room.you);
  const slots = rowSlots(rivals, (r.results ?? []).map((x) => x.pid), flip.done);

  const pitch = pitchFor(rivals.length);

  return (
    <div className="flex flex-1 flex-col gap-4 pb-4">
      <TargetHeader r={toRound(r)} of={room.settings.rounds}>
        <p className="font-tall text-glow text-5xl leading-none font-extrabold tabular-nums"><Count n={myTotal} format={fmt} /></p>
        <p className="text-sm font-semibold">{toGoText(myTotal, r.target, fmt)}</p>
      </TargetHeader>

      <div key={flip.card} className="deal relative mx-auto flex min-h-44 max-h-96 w-72 max-w-full flex-1">
        {pick ? (
          <BigCard name={pick.name} kind="cricket" unit={metric.label.toLowerCase()}
            value={flip.up && pick.total != null ? fmt(pick.total) : undefined} up={flip.up}
            tapped={flip.tapped} onTap={flip.done ? undefined : flip.tap} />
        ) : (
          <button type="button" disabled={flip.done} onClick={flip.tap}
            className="border-input text-muted-foreground flex w-full items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm">
            You had no pick here.
          </button>
        )}
      </div>

      <ul aria-label="Other players" className="relative w-full shrink-0" style={{ height: slots.length * pitch }}>
        {rivals.map((pid) => {
          const rival = room.players.find((p) => p.id === pid);
          const picks = r.picks[pid] ?? [];
          const total = totalAfter(picks, flip.turned);
          return (
            <li key={pid} className="absolute inset-x-0 top-0 flex h-8 items-center gap-3 transition-transform duration-500 motion-reduce:transition-none"
              style={{ transform: `translateY(${slots.indexOf(pid) * pitch}px)` }}>
              <PlayerMark index={room.players.findIndex((p) => p.id === pid)} />
              <span className="min-w-0 flex-1 truncate font-medium">{rival?.name ?? "Unknown"}</span>
              <span className="text-muted-foreground max-w-[45%] shrink truncate text-sm">
                {rivalLine(picks, flip, total, r.target, fmt)}
              </span>
              <span className="font-tall w-16 shrink-0 text-right text-xl leading-none font-extrabold tabular-nums"><Count n={total} format={fmt} /></span>
            </li>
          );
        })}
      </ul>

      {/* Kept in place once done, so nothing jumps while the rows settle. */}
      <div className={cn("flex justify-center", flip.done && "invisible")}>
        <Button variant="outline" className="h-11 min-w-28" onClick={onSkip}>Skip</Button>
      </div>
    </div>
  );
}
