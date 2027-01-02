import { useState } from "react";
import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { METRICS, parseTarget, randomTarget } from "@/game/metrics";
import type { CricketStat, RoomView } from "@cricket/shared";
import type { ScreenProps } from "../types";
import { Scores } from "./Scores";

const STATS: CricketStat[] = ["runs", "wickets"];

/** Round number the next round will have, and how many rounds the game has. */
export function roundLabel(room: RoomView): string {
  const next = (room.round?.no ?? 0) + 1;
  return `Round ${next} of ${room.settings.rounds}`;
}

/** The host picks the statistic and target. Everyone else waits for them. */
export function Setup({ link, room }: ScreenProps) {
  const host = room.players.find((p) => p.id === room.host);
  const isHost = room.you === room.host;
  const [stat, setStat] = useState<CricketStat>("runs");
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  const target = parseTarget(stat, text, room.settings.picks);
  const valid = target !== null && target > 0;

  const roll = () => {
    setText(METRICS[stat].format(randomTarget(stat, room.settings.picks)));
    setFailed(false);
  };

  const start = () => {
    if (!valid) { setFailed(true); return; }
    link.send({ t: "start", stat, target });
  };

  return (
    <div className="flex flex-col gap-8 pb-8">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">{roundLabel(room)}</p>
        <h2 className="font-display text-2xl font-bold tracking-tight" role={isHost ? undefined : "status"}>
          {isHost ? "Choose the target" : `${host?.name ?? "The host"} is choosing the target`}
        </h2>
      </div>

      {isHost ? (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); start(); }}>
          <ToggleGroup type="single" variant="outline" spacing={2} className="w-full" aria-label="Statistic"
            value={stat} onValueChange={(v) => { if (v) setStat(v as CricketStat); }}>
            {STATS.map((s) => (
              <ToggleGroupItem key={s} value={s} className="bg-card data-[state=on]:border-primary data-[state=on]:ring-primary h-12 flex-1 rounded-none data-[state=on]:ring-2">
                {METRICS[s].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="flex flex-col gap-2">
            <label htmlFor="target" className="font-medium">Target {METRICS[stat].label.toLowerCase()}</label>
            <div className="flex gap-2">
              <Input id="target" inputMode="numeric" autoComplete="off" value={text}
                placeholder={`e.g. ${METRICS[stat].example}`} aria-invalid={failed && !valid || undefined}
                aria-describedby="target-help" className="bg-card h-12 rounded-none text-base md:text-base"
                onChange={(e) => { setText(e.target.value); setFailed(false); }} />
              <Button type="button" variant="outline" className="h-12 rounded-none px-4" onClick={roll}>
                <Shuffle />
                <span>Random</span>
              </Button>
            </div>
            <p id="target-help" className={failed && !valid ? "text-destructive text-sm" : "text-muted-foreground text-sm"}>
              {failed && !valid ? "Type a whole number above zero, such as " + METRICS[stat].example + "." : `Each player picks ${room.settings.picks} ${room.settings.picks === 1 ? "cricketer" : "cricketers"} to reach it.`}
            </p>
          </div>

          <Button type="submit" className="h-12 rounded-none" disabled={!valid}>Start round</Button>
        </form>
      ) : null}

      <Scores room={room} />
    </div>
  );
}
