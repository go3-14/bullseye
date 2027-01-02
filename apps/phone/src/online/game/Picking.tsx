import { useEffect, useState, type ReactNode } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { search } from "@/game/data";
import { usePlayers } from "@/game/usePlayers";
import { cn } from "@/lib/utils";
import { BigCard } from "@/table/BigCard";
import { armFlip } from "@/table/flip";
import { useLight } from "@/table/light";
import { Rail } from "@/table/Rail";
import { TargetHeader } from "@/table/TargetHeader";
import type { ErrorCode, PlayerView, RoomView, RoundView } from "@cricket/shared";
import type { ScreenProps } from "../types";
import { toRound } from "./adapt";
import { Countdown } from "./Countdown";
import { LAND_MS, pickHeading, railFocus, stillPicking, waitingText } from "./PickLogic";
import { PickRivals, type Rival } from "./PickRivals";
import { PickSearch } from "./PickSearch";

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
  /** The slot of the card that has just landed, held on screen for a moment. */
  const [landed, setLanded] = useState<number | null>(null);
  const players = usePlayers();
  const roundKey = r ? `${room.gameId}:${r.no}` : "";
  const inRound = r ? r.order.includes(room.you) : false;

  useLight(0.7);
  // Only a player in the round saw the picking, so only they get the reveal.
  useEffect(() => {
    if (inRound) armFlip(roundKey);
  }, [roundKey, inRound]);

  useEffect(() => {
    setSending([]);
    setRemoving([]);
    setProblem(null);
    setLanded(null);
  }, [roundKey]);

  useEffect(() => {
    if (landed === null) return;
    const t = setTimeout(() => setLanded(null), LAND_MS);
    return () => clearTimeout(t);
  }, [landed]);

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
  const slots = mySlots(r, room.you, sending, removing);
  const full = slots.length >= n;
  const searchOpen = inRound && !full;
  const hits = players.status === "ready" && q.trim().length >= 2 ? search(players.db, q, r.stat) : [];
  const nameOf = (pid: string) => room.players.find((p) => p.id === pid)?.name ?? "Unknown";
  const countryOf = (name: string): string | null => {
    if (players.status !== "ready") return null;
    const k = norm(name);
    return players.db.rows.find((x) => x.lower === k)?.team ?? null;
  };
  const takenOf = (name: string) => takenLabel(room, r, name, sending);

  const send = (name: string) => {
    if (!link.send({ t: "pick", name })) return;
    setQ("");
    setSending((s) => [...s, name]);
    setProblem(null);
    setLanded(slots.length);
  };
  const unpick = (name: string) => {
    if (!link.send({ t: "unpick", name })) return;
    setRemoving((s) => [...s, name]);
    setProblem(null);
  };

  const rivals: Rival[] = r.order.filter((pid) => pid !== room.you).map((pid) => {
    const player = room.players.find((p) => p.id === pid);
    return {
      pid,
      name: nameOf(pid),
      seat: room.players.findIndex((p) => p.id === pid),
      note: player ? statusNote(player) : null,
      names: (r.picks[pid] ?? []).map((p) => p.name),
    };
  });
  // The round doesn't wait for players who have gone.
  const here = r.order.filter((pid) => room.players.find((p) => p.id === pid)?.status !== "away");
  const still = stillPicking(here, (pid) => (pid === room.you ? slots.length : (r.picks[pid] ?? []).length), n).map(nameOf);

  const alert: ReactNode = problem ? <p role="alert" className="text-destructive text-sm font-medium">{problem}</p> : null;

  const items = Array.from({ length: n }, (_, i) => {
    const s = slots[i];
    let node: ReactNode;
    if (s) {
      const pending = s.state === "sending";
      const leaving = removing.some((x) => norm(x) === norm(s.name));
      node = (
        <BigCard name={s.name} kind="cricket" note={countryOf(s.name)} className={cn(landed === i && "deal")}>
          <Button variant="outline" className="mt-3 h-11 w-full rounded-xl"
            disabled={pending || leaving || link.status !== "open"} onClick={() => unpick(s.name)}>
            {pending ? "Sending" : leaving ? "Removing" : "Swap this card"}
          </Button>
        </BigCard>
      );
    } else if (i === slots.length && searchOpen) {
      node = (
        <PickSearch heading={pickHeading(slots.length, n)} q={q} onQuery={setQ} players={players} hits={hits}
          takenOf={takenOf} canPick={link.status === "open"} onPick={send} alert={alert} />
      );
    } else {
      node = (
        <div aria-hidden className="border-glow/25 text-muted-foreground font-tall flex h-full items-center justify-center rounded-xl border border-dashed text-6xl font-extrabold">
          {i + 1}
        </div>
      );
    }
    return { key: `slot${i}`, node };
  });

  return (
    <div className="flex flex-1 flex-col gap-4 pb-4">
      <TargetHeader r={toRound(r)} of={room.settings.rounds}>
        <Countdown deadline={r.deadline} clockOffset={link.clockOffset} />
      </TargetHeader>

      <PickRivals rivals={rivals} n={n} />

      {inRound ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <Rail label="Your cards" items={items} focus={railFocus(landed, slots.length, n)}
            filled={Array.from({ length: n }, (_, i) => i < slots.length)} />
        </div>
      ) : (
        <p role="status" className="bg-card rounded-xl px-4 py-3">You're in from the next round.</p>
      )}

      <div className="flex flex-col gap-3">
        {inRound && full && (
          <p role="status" className="font-medium">
            {`Your cards are down. ${waitingText(still)}`.trim()}
          </p>
        )}
        {!searchOpen && alert}
        {room.you === room.host && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="h-12 rounded-xl">
                End round now
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-xl">
              <AlertDialogHeader>
                <AlertDialogTitle>End this round now?</AlertDialogTitle>
                <AlertDialogDescription>Players who have not filled their slots keep the picks they have.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">Keep picking</AlertDialogCancel>
                <AlertDialogAction className="h-11 rounded-xl" onClick={() => link.send({ t: "endRound" })}>End round</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}
