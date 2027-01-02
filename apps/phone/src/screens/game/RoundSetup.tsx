import { useState } from "react";
import { Shuffle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { KINDS, METRICS, kindOf, parseTarget, randomTarget } from "@/game/metrics";
import { startRound } from "@/game/rules";
import type { Game, GameKind, Stat } from "@/game/types";
import { plural, type Commit } from "./shared";

export function RoundSetup({ g, commit }: { g: Game; commit: Commit }) {
  return <TargetCard kind={kindOf(g)} no={g.rounds.length + 1} n={g.n} onStart={(stat, target) => commit(() => void startRound(g, stat, target))} />;
}

/** Choose what to add up and the target for round `no`. Also used by the host of an online room. */
export function TargetCard({ kind: gameKind, no, of, n, onStart }: {
  kind: GameKind; no: number; of?: number; n: number; onStart: (stat: Stat, target: number) => void;
}) {
  const kind = KINDS[gameKind];
  const [stat, setStat] = useState<Stat>(kind.stats[0]!);
  const metric = METRICS[stat];
  const [target, setTarget] = useState("");
  const start = () => {
    const t = parseTarget(stat, target, n);
    if (!t) return void toast.error(metric.max ? `Set a target up to ${metric.format(metric.max * n)}.` : "Set a target first.");
    onStart(stat, t);
  };
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-4">
        <CardTitle className="font-arcade text-lg leading-normal uppercase">Round {no}{of ? ` of ${of}` : ""}</CardTitle>
        <CardDescription>Everyone picks {plural(n, kind.one)}, in any order.</CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        <FieldGroup className="gap-5">
          <Field>
            <FieldLabel id="stat-label">Add up</FieldLabel>
            <ToggleGroup type="single" variant="outline" className="w-full" aria-labelledby="stat-label" value={stat}
              onValueChange={(v) => { if (v) { setStat(v as Stat); setTarget(""); } }}>
              {kind.stats.map((s) => (
                <ToggleGroupItem key={s} value={s} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-11 flex-1 text-base">{METRICS[s].label}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          <Field>
            <FieldLabel htmlFor="target">Target {metric.label}{metric.max ? ` total, up to ${metric.format(metric.max * n)}` : ""}</FieldLabel>
            <InputGroup className="h-12">
              <InputGroupInput id="target" className="font-arcade text-lg md:text-lg" inputMode={metric.inputMode} value={target}
                placeholder={metric.example} onChange={(e) => setTarget(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="sm" variant="secondary" className="relative h-9 after:absolute after:-inset-1" onClick={() => setTarget(metric.format(randomTarget(stat, n)).replaceAll(",", ""))}>
                  <Shuffle data-icon="inline-start" /> Random
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <Button size="lg" className="h-12 rounded-none text-base" onClick={start}>Start round</Button>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
