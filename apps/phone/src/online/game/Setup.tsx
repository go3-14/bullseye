import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TargetCard } from "@/screens/game/RoundSetup";
import type { ScreenProps } from "../types";
import { nameOf } from "./Reveal";
import { Scores } from "./Scores";

/** Between rounds: the host gets the one-phone game's target card, everyone else waits. */
export function Setup({ link, room }: ScreenProps) {
  const no = (room.round?.no ?? 0) + 1;
  return (
    <div className="flex flex-col gap-5 pb-8">
      {room.you === room.host ? (
        <TargetCard kind="cricket" no={no} of={room.settings.rounds} n={room.settings.picks}
          onStart={(stat, target) => { if (stat === "runs" || stat === "wickets") link.send({ t: "start", stat, target }); }} />
      ) : (
        <Card className="gap-4 py-5">
          <CardHeader className="px-4">
            <CardTitle className="font-tall text-2xl leading-none font-extrabold uppercase">Round {no} of {room.settings.rounds}</CardTitle>
            <CardDescription role="status">{nameOf(room, room.host)} is choosing the target.</CardDescription>
          </CardHeader>
        </Card>
      )}
      <Scores room={room} />
    </div>
  );
}
