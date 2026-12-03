import { useState } from "react";
import { SearchX, WifiOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { search, teamLine } from "@/game/data";
import { sum } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { CricketStat, Pick } from "@/game/types";
import { PickRow, resultList } from "./PickRow";
import { SearchBox } from "./SearchBox";

export function CricketSearch({ stat, players, takenBy, onPick }: {
  stat: CricketStat; players: PlayersState; takenBy: (key: string) => string | undefined; onPick: (p: Pick) => boolean;
}) {
  const [q, setQ] = useState("");
  const db = players.status === "ready" ? players.db : null;
  const hits = db ? search(db, q, stat) : [];
  const typed = q.trim().replace(/\s+/g, " ").slice(0, 40);
  const pick = (p: Pick) => { if (onPick(p)) setQ(""); };

  return (
    <>
      <SearchBox label="Search cricketers" placeholder="Try Virat or Kohli" value={q} onChange={setQ} />
      {players.status === "failed" && (
        <Alert>
          <WifiOff />
          <AlertDescription>The player list didn't load. Type any name and add it, then enter totals before the results.</AlertDescription>
        </Alert>
      )}
      {players.status === "loading" && (
        <div className="flex flex-col gap-2" role="status" aria-label="Loading players">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}
      {hits.length > 0 && (
        <ul className={resultList}>
          {hits.map((x) => (
            <PickRow key={x.name} title={x.name} note={teamLine(x)}
              detail={x.legal && x.legal !== x.name ? x.legal : x.alias && x.alias !== x.name ? x.alias : null}
              takenBy={takenBy(x.lower) ?? (x.aliasLower ? takenBy(x.aliasLower) : undefined)}
              onPick={() => pick({ name: x.name, total: sum(x[stat]!), parts: x[stat]!, src: x.src[stat], asof: x.asof, legal: x.legal })} />
          ))}
        </ul>
      )}
      {/* A hand-typed cricketer only when the list has nothing, so a listed player can't be added twice under another spelling. */}
      {typed.length >= 2 && !hits.length && players.status !== "loading" && (
        <Empty className="bg-card gap-4 border p-5 md:p-5">
          <EmptyHeader>
            <EmptyMedia variant="icon"><SearchX /></EmptyMedia>
            <EmptyTitle>No match in the list</EmptyTitle>
            <EmptyDescription>Add them yourself and type their total before the results.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" className="h-11 max-w-full rounded-none" onClick={() => pick({ name: typed, manual: true, total: null })}>
              <span className="truncate">Add “{typed}”</span>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </>
  );
}
