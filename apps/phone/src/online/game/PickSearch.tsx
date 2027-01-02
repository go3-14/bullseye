import type { ReactNode } from "react";
import { teamLine, type Cricketer } from "@/game/data";
import type { PlayersState } from "@/game/usePlayers";
import { SearchBox } from "@/screens/game/SearchBox";
import { Skeleton } from "@/components/ui/skeleton";

/** The card waiting to be filled: search, and a list of results the player taps to pick. */
export function PickSearch({ heading, q, onQuery, players, hits, takenOf, canPick, onPick, alert }: {
  heading: string;
  q: string;
  onQuery: (v: string) => void;
  players: PlayersState;
  hits: Cricketer[];
  /** Why a name can't be picked now, or null. */
  takenOf: (name: string) => string | null;
  canPick: boolean;
  onPick: (name: string) => void;
  /** Errors, shown where the player is looking. */
  alert: ReactNode;
}) {
  // Absolutely placed, like a card: its content must not size the rail.
  return (
    <section aria-label="Search cricketers" className="bg-card border-glow/40 absolute inset-0 flex flex-col gap-3 rounded-xl border p-4 shadow-[0_0_28px_-8px_var(--glow)]">
      <h2 className="font-tall text-3xl leading-none font-extrabold uppercase">{heading}</h2>
      <SearchBox label="Search cricketers" placeholder="Try Virat or Kohli" value={q} onChange={onQuery} />
      {alert}
      {players.status === "failed" && <p className="text-muted-foreground text-sm">The player list didn't load, so there is nothing to search.</p>}
      {players.status === "loading" && <Skeleton className="h-14 w-full" />}
      {players.status === "ready" && q.trim().length >= 2 && hits.length === 0 && (
        <p className="text-sm">No cricketer matches “{q.trim().slice(0, 40)}” in the list.</p>
      )}
      {hits.length > 0 && (
        <ul className="bg-background/40 min-h-0 flex-1 divide-y overflow-y-auto rounded-lg">
          {hits.map((x) => {
            const taken = takenOf(x.name);
            return (
              <li key={x.name}>
                <button type="button" aria-label={`Pick ${x.name}`} disabled={taken !== null || !canPick} onClick={() => onPick(x.name)}
                  className="group flex min-h-14 w-full items-center gap-3 py-2 pr-3 pl-3 text-left disabled:opacity-60">
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block font-medium break-words">{x.name}</span>
                    {teamLine(x) && <span className="text-muted-foreground block truncate text-sm">{teamLine(x)}</span>}
                    {taken && <span className="text-warn mt-1 block text-sm">{taken}</span>}
                  </span>
                  <span aria-hidden className="bg-primary text-primary-foreground font-tall shrink-0 rounded-full px-4 py-2 text-lg leading-none font-extrabold uppercase group-disabled:opacity-40">
                    Pick
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
