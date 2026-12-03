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
import type { Game, Stat } from "@/game/types";
import { plural, type Commit } from "./shared";

export function RoundSetup({ g, commit }: { g: Game; commit: Commit }) {
  const kind = KINDS[kindOf(g)];
  const [stat, setStat] = useState<Stat>(kind.stats[0]!);
  const metric = METRICS[stat];
  const [target, setTarget] = useState("");
  const start = () => {
    const t = parseTarget(stat, target, g.n);
    if (!t) return void toast.error(metric.max ? `Set a target up to ${metric.format(metric.max * g.n)}.` : "Set a target first.");
    commit(() => void startRound(g, stat, t));
  };
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-4">
        <CardTitle className="font-display text-2xl font-bold">Round {g.rounds.length + 1}</CardTitle>
        <CardDescription>Everyone picks {plural(g.n, kind.one)}, in any order.</CardDescription>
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
            <FieldLabel htmlFor="target">Target {metric.label}{metric.max ? ` total, up to ${metric.format(metric.max * g.n)}` : ""}</FieldLabel>
            <InputGroup className="h-12">
              <InputGroupInput id="target" className="font-display text-xl font-bold tabular-nums md:text-xl" inputMode={metric.inputMode} value={target}
                placeholder={metric.example} onChange={(e) => setTarget(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="sm" variant="secondary" className="relative h-9 after:absolute after:-inset-1" onClick={() => setTarget(metric.format(randomTarget(stat, g.n)).replaceAll(",", ""))}>
                  <Shuffle data-icon="inline-start" /> Random
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <Button size="lg" className="h-12 rounded-full text-base" onClick={start}>Start round</Button>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
