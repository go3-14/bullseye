import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePlayers } from "@/game/usePlayers";
import { ResultCard } from "@/screens/game/ResultCard";
import { isArmed } from "@/table/flip";
import { useFlip } from "@/table/useFlip";
import type { ClientMsg, RoomView } from "@cricket/shared";
import type { RoomLink, ScreenProps } from "../types";
import { toGame, toRound, toRows } from "./adapt";
import { flipCards, HOLD_MS, roundHeadline } from "./FlipMath";
import { FlipStage } from "./FlipStage";
import { Scores } from "./Scores";

export const nameOf = (room: RoomView, pid: string) => room.players.find((p) => p.id === pid)?.name ?? "?";

/** The host's one action for the screen, pinned to the bottom so it is never scrolled past; guests see who they wait for. */
export function HostBar({ room, link, label, msg }: { room: RoomView; link: RoomLink; label: string; msg: ClientMsg }) {
  return (
    <div className="bg-background/90 sticky bottom-0 -mx-4 mt-auto border-t px-4 pt-3 pb-4 backdrop-blur">
      {room.host === room.you ? (
        <Button size="lg" className="h-14 w-full text-lg" disabled={link.status !== "open"} onClick={() => link.send(msg)}>
          {label}
        </Button>
      ) : (
        <p role="status" className="text-muted-foreground text-center">{`Waiting for ${nameOf(room, room.host)}`}</p>
      )}
    </div>
  );
}

/**
 * The finished round. Picks played on this visit turn over one card at a time first; then the result:
 * the server's results, the scores, and the host's button.
 */
export function Reveal({ link, room }: ScreenProps) {
  const players = usePlayers();
  const r = room.round;
  const key = r ? `${room.gameId}:${r.no}` : "";
  const steps = r && r.order.includes(room.you) ? flipCards(r.picks) : 0;
  // Read once: a server update during the flip must not restart it.
  const [plays] = useState(() => steps > 0 && isArmed(key));
  const flip = useFlip(key, plays ? steps : 0);
  const [skipped, setSkipped] = useState(false);
  const [settled, setSettled] = useState(!plays);

  useEffect(() => {
    if (settled || !flip.done) return;
    if (skipped) { setSettled(true); return; }
    const t = setTimeout(() => setSettled(true), HOLD_MS);
    return () => clearTimeout(t);
  }, [settled, flip.done, skipped]);

  if (!r) return null;
  const rows = toRows(room, r);
  const winners = rows.filter((x) => x.win).map((x) => x.name);
  const last = r.no >= room.settings.rounds;

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* Filled once, when the result is in, so a screen reader announces it once. */}
      <p aria-live="polite" className="sr-only">{settled ? roundHeadline(winners) : ""}</p>
      {settled ? (
        <>
          <ResultCard key={key} g={toGame(room)} r={toRound(r)} rows={rows} of={room.settings.rounds}
            db={players.status === "ready" ? players.db : null} latest />
          <Scores room={room} />
          <HostBar room={room} link={link} label={last ? "See final scores" : "Next round"} msg={{ t: "next" }} />
        </>
      ) : (
        <FlipStage room={room} r={r} flip={flip} onSkip={() => { setSkipped(true); flip.skip(); }} />
      )}
    </div>
  );
}
