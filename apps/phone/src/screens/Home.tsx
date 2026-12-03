import { Clapperboard, Trash2, Trophy, Users, Volleyball } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { KeyField } from "@/components/KeyField";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { KINDS, kindOf } from "@/game/metrics";
import { scoreboard } from "@/game/rules";
import type { Game, GameKind } from "@/game/types";
import { cn } from "@/lib/utils";
import { plural } from "./game/shared";

const TILES = [
  { kind: "movies", title: "New movie game", hint: "Letterboxd or IMDb", icon: Clapperboard, colour: "bg-movies" },
  { kind: "cricket", title: "New cricket game", hint: "Runs or wickets", icon: Volleyball, colour: "bg-cricket" },
] as const;

export function Home({ games, saveOk, onNew, onOpen, onDelete }: {
  games: Game[]; saveOk: boolean; onNew: (kind: GameKind) => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-6 pt-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight">Closest Call</h1>
        <p className="text-muted-foreground max-w-sm leading-relaxed">
          Set a target and take turns picking. Whoever's picks add up closest wins the round.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3">
        {TILES.map(({ kind, title, hint, icon: Icon, colour }) => (
          <button key={kind} type="button" onClick={() => onNew(kind)}
            className={cn("focus-visible:ring-ring flex min-h-36 flex-col items-start justify-between gap-3 rounded-none p-4 text-left text-on-kind outline-none transition-transform focus-visible:ring-[3px] focus-visible:ring-offset-2 active:scale-[0.98]", colour)}>
            <Icon className="size-8" />
            <span>
              <span className="font-display block text-xl leading-tight font-extrabold">{title}</span>
              <span className="block text-sm">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      {!saveOk && (
        <Alert>
          <AlertDescription>This browser isn't saving data, so games will be lost when you close the page.</AlertDescription>
        </Alert>
      )}
      {games.length === 0 ? (
        <Empty className="border p-8 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Users /></EmptyMedia>
            <EmptyTitle>No games yet</EmptyTitle>
            <EmptyDescription>Start one and pass the phone around.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">Your games</h2>
          {games.map((g) => {
            const sb = scoreboard(g);
            const played = g.rounds.filter((r) => r.status === "done").length;
            const leaders = sb[0] && sb[0].wins > 0 ? sb.filter((x) => x.wins === sb[0]!.wins).map((x) => x.name) : [];
            return (
              <Card key={g.id} className="active:bg-accent relative gap-3 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="font-display min-w-0 text-lg font-bold">
                    <button type="button" className="max-w-full truncate text-left outline-none after:absolute after:inset-0 after:rounded-none focus-visible:after:ring-ring focus-visible:after:ring-2"
                      onClick={() => onOpen(g.id)} aria-label={`Open ${g.name}`}>
                      {g.name}
                    </button>
                  </CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="rounded-none">{KINDS[kindOf(g)].label}</Badge>
                    <span>{g.n} each, {plural(played, "round")} played</span>
                  </CardDescription>
                  <CardAction className="relative z-[1]">
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-muted-foreground -mt-2 -mr-2 size-11 rounded-none" aria-label={`Delete ${g.name}`}>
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
                          <AlertDialogAction className="bg-destructive hover:bg-destructive/90 h-11 text-white" onClick={() => onDelete(g.id)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 px-4">
                  <div className="flex items-center gap-2">
                    <div className="flex shrink-0 gap-1">
                      {g.players.slice(0, 6).map((p, i) => <PlayerAvatar key={p.id} name={p.name} index={i} className="size-7" />)}
                    </div>
                    <span className="text-muted-foreground min-w-0 truncate text-sm">{g.players.map((p) => p.name).join(", ")}</span>
                  </div>
                  {leaders.length > 0 && (
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <Trophy className="text-primary size-4 shrink-0" /> <span className="truncate">{leaders.join(" and ")} leading</span>
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}
      <div className="pb-6"><KeyField /></div>
    </div>
  );
}
