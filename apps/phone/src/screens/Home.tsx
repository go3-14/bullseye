import { Plus, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { AppBar } from "@/components/AppBar";
import { scoreboard } from "@/game/rules";
import type { Game } from "@/game/types";

export function Home({ games, saveOk, onNew, onOpen, onDelete }: {
  games: Game[]; saveOk: boolean; onNew: () => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
}) {
  return (
    <>
      <AppBar title="Cricket Challenge" />
      <p className="text-muted-foreground mb-5 text-[0.95rem] leading-relaxed">
        Set a target, everyone picks cricketers, and their international totals are added up. Closest to the target wins.
      </p>
      <Button size="lg" className="h-12 w-full text-base" onClick={onNew}>
        <Plus /> New game
      </Button>
      {!saveOk && (
        <p className="border-warn text-warn mt-4 rounded-lg border px-3 py-2 text-sm">
          This browser isn't saving data, so games will be lost when you close the page.
        </p>
      )}
      {games.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center text-sm">No games yet.</p>
      ) : (
        <h2 className="text-muted-foreground mt-8 mb-3 text-xs font-medium tracking-wider uppercase">Your games</h2>
      )}
      <div className="flex flex-col gap-3">
        {games.map((g) => {
          const sb = scoreboard(g);
          const played = g.rounds.filter((r) => r.status === "done").length;
          const leaders = sb[0] && sb[0].wins > 0 ? sb.filter((x) => x.wins === sb[0]!.wins).map((x) => x.name) : [];
          return (
            <Card key={g.id} className="relative gap-3 py-4 active:bg-accent/60">
              <CardHeader className="px-4">
                <CardTitle className="text-base">
                  <button className="text-left after:absolute after:inset-0" onClick={() => onOpen(g.id)} aria-label={`Open ${g.name}`}>
                    {g.name}
                  </button>
                </CardTitle>
                <CardDescription>
                  {g.players.map((p) => p.name).join(", ")}
                </CardDescription>
                <CardAction className="relative z-[1]">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-muted-foreground -mt-2 -mr-2 size-11" aria-label={`Delete ${g.name}`}>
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
                        <AlertDialogAction className="bg-destructive h-11 text-white hover:bg-destructive/90" onClick={() => onDelete(g.id)}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </CardAction>
              </CardHeader>
              <CardContent className="text-muted-foreground flex items-center gap-x-3 gap-y-1 px-4 text-sm flex-wrap">
                <span>{g.n} each</span>
                <span aria-hidden>·</span>
                <span>{played} round{played === 1 ? "" : "s"}</span>
                {leaders.length > 0 && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="text-foreground inline-flex items-center gap-1 font-medium">
                      <Trophy className="text-win size-3.5" /> {leaders.join(" & ")} leading
                    </span>
                  </>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
