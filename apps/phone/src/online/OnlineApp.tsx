import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chat } from "./Chat";
import { Join } from "./Join";
import { Lobby } from "./Lobby";
import { Over } from "./game/Over";
import { Picking } from "./game/Picking";
import { Reveal } from "./game/Reveal";
import { Setup } from "./game/Setup";
import { RoomBar } from "./RoomBar";
import { recordGame } from "./record";
import { getGuest } from "./guest";
import { errorText, ENDED_TEXT, type EndedReason } from "./messages";
import { useRoom } from "./useRoom";
import type { ScreenProps } from "./types";

/**
 * Online play. Without `live` the visit starts at Join (name, then create or join). With it, the
 * phone connects to `code` and shows the screen for the room's phase.
 */
export function OnlineApp({ code, live, onJoin, onLeave }: {
  code: string | null; live: boolean; onJoin: (code: string) => void; onLeave: () => void;
}) {
  if (code === null || !live) return <Join linkCode={code} onJoin={onJoin} onBack={onLeave} />;
  return <Session code={code} onLeave={onLeave} />;
}

/** A connection to one room. Remounted to take the room over from another device. */
function Session({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [attempt, setAttempt] = useState(0);
  return <Connected key={attempt} code={code} onLeave={onLeave} onTakeOver={() => setAttempt((n) => n + 1)} />;
}

function Connected({ code, onLeave, onTakeOver }: { code: string; onLeave: () => void; onTakeOver: () => void }) {
  const link = useRoom(code, getGuest().name);
  const { room, ended } = link;
  const recorded = useRef<string | null>(null);

  useEffect(() => link.onError((c, name) => {
    // Chat and picking (errors that name a cricketer) show their own next to the controls.
    if (!c.startsWith("chat-") && name === undefined) toast.error(errorText(c));
  }), [link.onError]);

  useEffect(() => {
    if (!room || room.phase !== "over" || recorded.current === room.gameId) return;
    recorded.current = room.gameId;
    recordGame(room);
  }, [room]);

  const leave = () => {
    if (link.status === "open") link.send({ t: "leave" });
    onLeave();
  };

  if (ended) return <Ended reason={ended} onHome={onLeave} onTakeOver={ended === "replaced" ? onTakeOver : null} />;

  return (
    <>
      <RoomBar code={code} reconnecting={link.status === "reconnecting"} onLeave={leave}>
        {room && <Chat link={link} room={room} />}
      </RoomBar>
      {room ? <Screen room={room} link={link} /> : <p role="status" className="text-muted-foreground flex flex-1 items-center justify-center py-8 text-lg">Connecting to the room</p>}
    </>
  );
}

function Screen(props: ScreenProps) {
  switch (props.room.phase) {
    case "lobby": return <Lobby {...props} />;
    case "setup": return <Setup {...props} />;
    case "picking": return <Picking {...props} />;
    case "reveal": return <Reveal {...props} />;
    case "over": return <Over {...props} />;
  }
}

function Ended({ reason, onHome, onTakeOver }: { reason: EndedReason; onHome: () => void; onTakeOver: (() => void) | null }) {
  return (
    <section role="alert" className="flex flex-1 flex-col gap-6 py-8">
      <p className="text-xl leading-snug">{ENDED_TEXT[reason]}</p>
      <div className="flex flex-col gap-3">
        {onTakeOver && <Button className="h-14 w-full" onClick={onTakeOver}>Play here instead</Button>}
        <Button variant="outline" className="h-12 w-full rounded-xl" onClick={onHome}>Back to home</Button>
      </div>
    </section>
  );
}

