import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { KeyField } from "@/components/KeyField";
import { BigCard } from "@/table/BigCard";
import { KINDS, kindOf } from "@/game/metrics";
import { scoreboard } from "@/game/rules";
import type { Game, GameKind } from "@/game/types";
import { loadRecord } from "@/online/record";
import { onlineAvailable } from "@/online/server";
import { plural } from "./game/shared";

const MODES = [
  { kind: "movies", hint: "Letterboxd or IMDb ratings" },
  { kind: "cricket", hint: "Career runs or wickets" },
] as const;

export function Home({ games, saveOk, onNew, onOpen, onDelete, onPlayOnline }: {
  games: Game[]; saveOk: boolean; onNew: (kind: GameKind) => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
  onPlayOnline: () => void;
}) {
  const [record] = useState(loadRecord);
  return (
    <div className="flex flex-col gap-8 pt-6">
      <header className="flex flex-col gap-3">
        <img src="./logo.svg" alt="" width={56} height={56} className="size-14" />
        <h1 className="font-tall text-[5rem] leading-[0.85] font-extrabold uppercase">Bullseye</h1>
        <p className="text-muted-foreground text-lg leading-snug">Pick so your total lands closest to the target.</p>
      </header>

      {onlineAvailable && (
        <section aria-labelledby="online" className="flex flex-col gap-3">
          <h2 id="online" className="font-tall text-2xl font-extrabold uppercase">Online</h2>
          <Button size="lg" onClick={onPlayOnline} aria-label="Play with friends" className="h-14 w-full">
            Play with friends
          </Button>
          <p className="text-muted-foreground">Everyone on their own phone.</p>
          {record.played > 0 && (
            <p className="text-muted-foreground text-sm">
              Played {record.played}, won {record.won}. Streak {record.streak}, best {record.best}.
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="one-phone" className="flex flex-col gap-3">
        <h2 id="one-phone" className="font-tall text-2xl font-extrabold uppercase">One phone</h2>
        <nav aria-label="Start a new game" className="grid grid-cols-2 gap-3">
          {MODES.map(({ kind, hint }) => (
            <div key={kind} className="relative aspect-[5/7] w-full">
              <BigCard name={KINDS[kind].label} kind={kind} tapLabel={`New ${KINDS[kind].one === "movie" ? "movie" : "cricket"} game`}
                onTap={() => onNew(kind)}>
                <span className="mt-1 text-sm leading-tight font-semibold">{hint}</span>
              </BigCard>
            </div>
          ))}
        </nav>
      </section>

      {!saveOk && (
        <Alert>
          <AlertDescription>This browser isn't saving data, so games will be lost when you close the page.</AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="saved" className="flex flex-col gap-3">
        <h2 id="saved" className="font-tall text-2xl font-extrabold uppercase">Saved games</h2>
        {games.length === 0 ? (
          <p className="text-muted-foreground bg-card rounded-xl p-4">No saved games. Pick a mode to start.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {games.map((g) => {
              const sb = scoreboard(g);
              const played = g.rounds.filter((r) => r.status === "done").length;
              const top = sb[0] && sb[0].wins > 0 ? sb.filter((x) => x.wins === sb[0]!.wins) : [];
              const kind = kindOf(g);
              return (
                <li key={g.id} className="group bg-card relative flex items-center gap-2 rounded-xl py-3 pr-2 pl-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <button type="button" onClick={() => onOpen(g.id)} aria-label={`Open ${g.name}`}
                      className="line-clamp-2 break-words text-left text-lg font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-ring focus-visible:after:ring-2">
                      {g.name}
                    </button>
                    <span className="text-muted-foreground flex flex-wrap gap-x-3 text-sm">
                      <span className={kind === "movies" ? "text-movies" : "text-cricket"}>{KINDS[kind].label}</span>
                      <span>{g.players.length} players</span>
                      <span>{plural(played, "round")}</span>
                    </span>
                    {top.length > 0 && (
                      <span className="text-win text-sm font-semibold">{top.map((x) => x.name).join(" and ")} {top.length > 1 ? "lead" : "leads"} with {top[0]!.wins}</span>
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
