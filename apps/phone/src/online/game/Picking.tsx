import { useEffect, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/Chip";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { search, teamLine } from "@/game/data";
import { usePlayers } from "@/game/usePlayers";
import type { ErrorCode, PlayerView, RoomView, RoundView } from "@cricket/shared";
import { SearchBox } from "@/screens/game/SearchBox";
import { resultList } from "@/screens/game/PickRow";
import { RoundHeader } from "@/screens/game/shared";
import type { ScreenProps } from "../types";
import { toRound } from "./adapt";
import { Countdown } from "./Countdown";

const norm = (s: string) => s.trim().toLowerCase();

/** What a player should read when a pick or unpick is refused. Chat errors are left to the chat panel. */
export function pickError(code: ErrorCode, name?: string): string | null {
  const who = name ?? "That cricketer";
  switch (code) {
    case "taken": return `${who} is already picked.`;
    case "slots-full": return "All your picks are in.";
    case "too-late": return "Time is up for this round.";
    case "not-in-round": return "You're in from the next round.";
    case "unknown-player": return `${who} is not on the player list.`;
    case "wrong-phase": return "This round is not taking picks any more.";
    case "bad-name": return `${who} can't be picked.`;
    case "chat-link": case "chat-slur": case "chat-too-fast": case "chat-too-long": return null;
    default: return "That did not work. Try again.";
  }
}

/** Why a cricketer can't be picked now, or null when they can. `sending` holds picks not yet confirmed. */
export function takenLabel(room: RoomView, r: RoundView, name: string, sending: string[]): string | null {
  const k = norm(name);
  if ((r.picks[room.you] ?? []).some((p) => norm(p.name) === k) || sending.some((s) => norm(s) === k)) return "Picked by you";
  for (const [pid, list] of Object.entries(r.picks)) {
    if (list.some((p) => norm(p.name) === k)) {
      return `Picked by ${room.players.find((p) => p.id === pid)?.name ?? "another player"}`;
    }
  }
  if (room.used[r.stat].some((u) => norm(u) === k)) return "Used in an earlier round";
  return null;
}

/** Your picks as the room has them, with sends not yet confirmed added and removals not yet confirmed kept. */
function mySlots(r: RoundView, you: string, sending: string[], removing: string[]) {
  const confirmed = (r.picks[you] ?? []).map((p) => p.name);
  const kept = confirmed.filter((n) => !removing.some((x) => norm(x) === norm(n)));
  const waiting = sending.filter((n) => !confirmed.some((c) => norm(c) === norm(n)));
  return [
    ...kept.map((name) => ({ name, state: "picked" as const })),
    ...waiting.map((name) => ({ name, state: "sending" as const })),
  ];
}

function statusNote(p: PlayerView): string | null {
  return p.status === "dropped" ? "Dropped" : p.status === "away" ? "Away" : null;
}

/** Picks for one round. Picks go to the server at once; a pick stays pending until the room shows it or an error names it. */
export function Picking({ link, room }: ScreenProps) {
  const r = room.round;
  const [q, setQ] = useState("");
  const [sending, setSending] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const players = usePlayers();
  const roundKey = r ? `${room.gameId}:${r.no}` : "";

  useEffect(() => {
    setSending([]);
    setRemoving([]);
    setProblem(null);
  }, [roundKey]);

  useEffect(() => link.onError((code, name) => {
    const msg = pickError(code, name);
    if (msg === null) return;
    if (name) {
      const k = norm(name);
      setSending((s) => s.filter((x) => norm(x) !== k));
      setRemoving((s) => s.filter((x) => norm(x) !== k));
    } else {
      setSending([]);
      setRemoving([]);
    }
    setProblem(msg);
  }), [link]);

  // Once the room shows a pick or its removal it is no longer pending, so a later change to the same name starts clean.
  const mine = r ? (r.picks[room.you] ?? []).map((p) => norm(p.name)).join("|") : "";
  useEffect(() => {
    const names = mine.split("|");
    setSending((s) => s.filter((x) => !names.includes(norm(x))));
    setRemoving((s) => s.filter((x) => names.includes(norm(x))));
  }, [mine]);

  // A dropped connection may have lost what was on its way. The room sent on reconnecting says what arrived.
  useEffect(() => {
    if (link.status === "open") return;
    setSending([]);
    setRemoving([]);
  }, [link.status]);

  if (!r) return <p role="status" className="text-muted-foreground">Waiting for the round to start.</p>;

  const n = room.settings.picks;
  const inRound = r.order.includes(room.you);
  const slots = mySlots(r, room.you, sending, removing);
  const full = slots.length >= n;
  const hits = players.status === "ready" && q.trim().length >= 2 ? search(players.db, q, r.stat) : [];
  const nameOf = (pid: string) => room.players.find((p) => p.id === pid)?.name ?? "Unknown";

  const send = (name: string) => {
    if (!link.send({ t: "pick", name })) return;
    setQ("");
    setSending((s) => [...s, name]);
    setProblem(null);
  };
  const unpick = (name: string) => {
    if (!link.send({ t: "unpick", name })) return;
    setRemoving((s) => [...s, name]);
    setProblem(null);
  };

  return (
    <div className="flex flex-col gap-6 pb-8">
      <RoundHeader r={toRound(r)} of={room.settings.rounds} />
      <Countdown deadline={r.deadline} clockOffset={link.clockOffset} />

      {inRound ? (
      <section aria-labelledby="your-picks" className="flex flex-col gap-2">
        <h2 id="your-picks" className="font-display text-lg font-bold">Your picks</h2>
        <div className="flex flex-col gap-2">
          {Array.from({ length: n }, (_, i) => {
            const s = slots[i];
            if (!s) return <span key={`e${i}`} className="border-input h-9 rounded-none border border-dashed" aria-hidden />;
            const leaving = removing.some((x) => norm(x) === norm(s.name));
            if (s.state === "sending") {
              return <Chip key={`s${s.name}`} label={s.name} className="opacity-70">{s.name} (sending)</Chip>;
            }
            return (
              <Chip key={s.name} label={s.name} onRemove={leaving ? undefined : () => unpick(s.name)}>
                {leaving ? `${s.name} (removing)` : s.name}
              </Chip>
            );
          })}
        </div>
        {inRound && full && <p className="text-muted-foreground text-sm">All your picks are in.</p>}
        {problem && <p role="alert" className="text-destructive text-sm">{problem}</p>}
      </section>
      ) : (
        <p role="status" className="bg-card border px-4 py-3">You're in from the next round.</p>
      )}

      {inRound && !full && (
        <section aria-label="Search cricketers" className="flex flex-col gap-3">
          <SearchBox label="Search cricketers" placeholder="Try Virat or Kohli" value={q} onChange={setQ} />
          {players.status === "failed" && <p className="text-muted-foreground text-sm">The player list didn't load, so there is nothing to search.</p>}
          {players.status === "loading" && <Skeleton className="h-14 w-full" />}
          {hits.length > 0 && (
            <ul className={resultList}>
              {hits.map((x) => {
                const taken = takenLabel(room, r, x.name, sending);
                return (
                  <li key={x.name} className="flex items-center gap-3 py-2 pr-2 pl-4">
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 font-medium break-words">{x.name}</div>
                      {teamLine(x) && <div className="text-muted-foreground truncate text-sm">{teamLine(x)}</div>}
                      {taken && <p className="text-warn mt-1 text-sm">{taken}</p>}
                    </div>
                    <Button className="h-11 rounded-none px-5" disabled={taken !== null || link.status !== "open"} aria-label={`Pick ${x.name}`}
                      onClick={() => send(x.name)}>
                      Pick
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {players.status === "ready" && q.trim().length >= 2 && hits.length === 0 && (
            <p className="bg-card border px-4 py-3">No cricketer matches “{q.trim().slice(0, 40)}” in the list.</p>
          )}
        </section>
      )}

      <Card className="gap-1 py-5">
        <CardHeader className="px-4"><CardTitle className="font-display text-lg font-bold">Picks so far</CardTitle></CardHeader>
        <CardContent className="flex flex-col px-4">
          {r.order.map((pid, idx) => {
            const mine = pid === room.you;
            const names = mine ? slots.map((s) => s.name) : (r.picks[pid] ?? []).map((p) => p.name);
            const player = room.players.find((p) => p.id === pid);
            const note = player ? statusNote(player) : null;
            return (
              <div key={pid}>
                {idx > 0 && <Separator />}
                <div className="flex flex-col gap-2 py-3">
                  <div className="flex items-center gap-2">
                    <PlayerAvatar name={nameOf(pid)} index={room.players.findIndex((p) => p.id === pid)} className="size-7" />
                    <span className="min-w-0 flex-1 truncate font-medium">{nameOf(pid)}</span>
                    {mine && <span className="text-muted-foreground shrink-0 text-sm">(you)</span>}
                    {note && <span className="text-warn shrink-0 text-sm">{note}</span>}
                    <span className="text-muted-foreground shrink-0 text-sm tabular-nums">{names.length} of {n}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {names.map((name) => <Chip key={name} label={name}>{name}</Chip>)}
                    {Array.from({ length: Math.max(0, n - names.length) }, (_, i) => (
                      <span key={`e${i}`} className="border-input h-9 w-14 rounded-none border border-dashed" aria-hidden />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {room.you === room.host && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="h-12 rounded-none">
              End round now
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="rounded-none">
            <AlertDialogHeader>
              <AlertDialogTitle>End this round now?</AlertDialogTitle>
              <AlertDialogDescription>Players who have not filled their slots keep the picks they have.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 rounded-none">Keep picking</AlertDialogCancel>
              <AlertDialogAction className="h-11 rounded-none" onClick={() => link.send({ t: "endRound" })}>End round</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
