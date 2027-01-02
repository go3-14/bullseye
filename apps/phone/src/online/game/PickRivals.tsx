import { useId, useState } from "react";
import { PlayerMark } from "@/table/PlayerMark";
import { cn } from "@/lib/utils";

export interface Rival {
  pid: string;
  name: string;
  /** Position in the room, for the colour bar. */
  seat: number;
  /** "Dropped" or "Away", where it applies. */
  note: string | null;
  /** Names picked so far this round. */
  names: string[];
}

/** The other players in the round: a thin strip of pips, and a tap to see what each has picked. */
export function PickRivals({ rivals, n }: { rivals: Rival[]; n: number }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (rivals.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setOpen((o) => !o)}
        className={cn("grid min-h-11 w-full content-center items-center gap-x-4 gap-y-1 text-left", rivals.length === 1 ? "grid-cols-[1fr_auto]" : "grid-cols-2")}>
        {rivals.map((p) => (
          <span key={p.pid} className="flex min-w-0 items-center gap-1.5 text-sm">
            <PlayerMark index={p.seat} />
            <span className="min-w-0 truncate font-semibold">{p.name}</span>
            {p.note && <span className="text-warn shrink-0 text-sm">{p.note}</span>}
            <span role="img" aria-label={`${p.names.length} of ${n}`} className="ml-auto inline-flex shrink-0 gap-0.5">
              {Array.from({ length: n }, (_, i) => (
                <i key={i} className={cn("size-1.5 rounded-full", i < p.names.length ? "bg-glow" : "ring-glow/60 ring-1")} />
              ))}
            </span>
          </span>
        ))}
        <span className="text-muted-foreground text-sm underline underline-offset-4">{open ? "Hide picks" : "Show picks"}</span>
      </button>
      {open && (
        <ul id={listId} className="bg-card divide-y rounded-xl px-4 text-sm">
          {rivals.map((p) => (
            <li key={p.pid} className="flex gap-3 py-2">
              <span className="min-w-0 shrink-0 max-w-[40%] truncate font-semibold">{p.name}</span>
              <span className="text-muted-foreground min-w-0 flex-1 text-right break-words">{p.names.length ? p.names.join(", ") : "No picks yet"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
