import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { KeyField } from "@/components/KeyField";
import { KINDS, kindOf } from "@/game/metrics";
import { scoreboard } from "@/game/rules";
import type { Game, GameKind } from "@/game/types";
import { cn } from "@/lib/utils";
import { loadRecord } from "@/online/record";
import { onlineAvailable } from "@/online/server";
import { plural } from "./game/shared";

const MODES = [
  { kind: "movies", hint: "Letterboxd or IMDb ratings", colour: "text-movies", edge: "hover:border-movies focus-visible:border-movies" },
  { kind: "cricket", hint: "Career runs or wickets", colour: "text-cricket", edge: "hover:border-cricket focus-visible:border-cricket" },
] as const;

/** The arcade cursor: shows on the row under the finger or keyboard focus. */
const cursor = "text-win invisible group-hover:visible group-focus-visible:visible motion-safe:animate-blink";

export function Home({ games, saveOk, onNew, onOpen, onDelete, onPlayOnline }: {
  games: Game[]; saveOk: boolean; onNew: (kind: GameKind) => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
  onPlayOnline: () => void;
}) {
  const [record] = useState(loadRecord);
  return (
    <div className="flex flex-col gap-8 pt-10">
      <header className="flex flex-col gap-4">
        <img src="./logo.svg" alt="" width={96} height={96} className="size-24 [image-rendering:pixelated]" />
        <h1 className="font-arcade text-[2.25rem] leading-none uppercase">Bullseye</h1>
        <div className="border-win h-2 border-y-2" />
        <p className="text-muted-foreground max-w-xs text-lg leading-snug">Pick so your total lands closest to the target.</p>
      </header>

      {onlineAvailable && (
        <section aria-labelledby="online" className="flex flex-col gap-2">
          <h2 id="online" className="font-arcade text-sm uppercase">Online</h2>
          <button type="button" onClick={onPlayOnline} aria-label="Play with friends"
            className="group bg-card flex min-h-20 py-3 items-center gap-3 border-2 border-transparent px-3 text-left outline-none active:translate-y-0.5 hover:border-cricket focus-visible:border-cricket">
            <span aria-hidden className={cursor}>▶</span>
            <span className="flex min-w-0 flex-col gap-2">
              <span className="font-arcade text-cricket text-xl uppercase">Play with friends</span>
              <span className="text-muted-foreground">Everyone on their own phone</span>
            </span>
          </button>
          {record.played > 0 && (
            <p className="text-muted-foreground text-sm">
              Played {record.played}, won {record.won}. Streak {record.streak}, best {record.best}.
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="one-phone" className="flex flex-col gap-2">
        <h2 id="one-phone" className="font-arcade text-sm uppercase">One phone</h2>
        <nav aria-label="Start a new game" className="flex flex-col gap-2">
          {MODES.map(({ kind, hint, colour, edge }) => (
            <button key={kind} type="button" onClick={() => onNew(kind)} aria-label={`New ${KINDS[kind].one === "movie" ? "movie" : "cricket"} game`}
              className={cn("group bg-card flex min-h-20 items-center gap-3 border-2 border-transparent px-3 text-left outline-none active:translate-y-0.5", edge)}>
              <span aria-hidden className={cursor}>▶</span>
              <span className="flex min-w-0 flex-col gap-2">
                <span className={cn("font-arcade text-xl uppercase", colour)}>{KINDS[kind].label}</span>
                <span className="text-muted-foreground">{hint}</span>
              </span>
            </button>
          ))}
        </nav>
      </section>

      {!saveOk && (
        <Alert>
          <AlertDescription>This browser isn't saving data, so games will be lost when you close the page.</AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="saved" className="flex flex-col gap-3">
        <h2 id="saved" className="font-arcade text-sm uppercase">Saved games</h2>
        {games.length === 0 ? (
          <p className="text-muted-foreground border-border border-y-2 py-5">No saved games. Pick a mode to start.</p>
        ) : (
          <ul className="border-border divide-border divide-y-2 border-y-2">
            {games.map((g) => {
              const sb = scoreboard(g);
              const played = g.rounds.filter((r) => r.status === "done").length;
              const top = sb[0] && sb[0].wins > 0 ? sb.filter((x) => x.wins === sb[0]!.wins) : [];
              const kind = kindOf(g);
              return (
                <li key={g.id} className="group relative flex items-center gap-2 py-3 pl-1">
                  <span aria-hidden className={cn(cursor, "group-focus-within:visible")}>▶</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <button type="button" onClick={() => onOpen(g.id)} aria-label={`Open ${g.name}`}
                      className="truncate text-left text-lg font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-ring focus-visible:after:ring-2">
                      {g.name}
                    </button>
                    <span className="text-muted-foreground flex flex-wrap gap-x-3 text-sm">
                      <span className={kind === "movies" ? "text-movies" : "text-cricket"}>{KINDS[kind].label}</span>
                      <span>{g.players.length} players</span>
                      <span>{plural(played, "round")}</span>
                    </span>
                    {top.length > 0 && (
                      <span className="text-win truncate text-sm">★ {top.map((x) => x.name).join(" and ")} {top.length > 1 ? "lead" : "leads"} with {top[0]!.wins}</span>
                    )}
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive relative z-[1] size-11" aria-label={`Delete ${g.name}`}>
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete “{g.name}”?</AlertDialogTitle>
                        <AlertDialogDescription>All its rounds and picks will be removed from this phone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="h-11">Keep</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-background hover:bg-destructive h-11 hover:brightness-110" onClick={() => onDelete(g.id)}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="pb-6"><KeyField /></div>
    </div>
  );
}
