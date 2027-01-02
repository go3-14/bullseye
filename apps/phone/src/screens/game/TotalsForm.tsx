import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LetterboxdLink } from "./LetterboxdLink";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { METRICS, parseScore } from "@/game/metrics";
import { needsTotals, pickKey } from "@/game/rules";
import type { Game, Round } from "@/game/types";
import { armFlip } from "@/table/flip";
import { useLight } from "@/table/light";
import { roundFlipKey, type Commit } from "./shared";

export function TotalsForm({ g, r, commit }: { g: Game; r: Round; commit: Commit }) {
  useLight(0.8);
  const [vals, setVals] = useState<Record<string, string>>({});
  const need = needsTotals(r);
  const metric = METRICS[r.stat];
  const cricket = r.stat === "runs" || r.stat === "wickets";
  const submit = () => {
    const value = (name: string) => parseScore(r.stat, vals[name]);
    for (const p of need) if (value(pickKey(p)) == null) return void toast.error(`Enter a valid ${metric.label} number for ${p.name}.`);
    commit(() => { for (const p of need) p.total = value(pickKey(p)); r.status = "done"; armFlip(roundFlipKey(g, r)); });
  };
  return (
    <Card className="bg-card gap-4 rounded-xl py-5">
      <CardHeader className="px-4">
        <CardTitle className="font-tall text-3xl leading-none font-extrabold uppercase">{cricket ? "Enter the missing totals" : "Enter the missing ratings"}</CardTitle>
        <CardDescription>
          {cricket ? `These were added by hand. Look up each career ${r.stat} total across Tests, ODIs and T20Is.`
            : `These have no ${metric.label} rating yet. Look each one up and type it, out of ${metric.format(metric.max!)}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        <FieldGroup className="gap-4">
          {need.map((p) => (
            <Field key={pickKey(p)}>
              <FieldLabel htmlFor={`m-${pickKey(p)}`}>{p.name}</FieldLabel>
              <Input id={`m-${pickKey(p)}`} className="h-11" inputMode={metric.inputMode} value={vals[pickKey(p)] ?? ""}
                onChange={(e) => setVals({ ...vals, [pickKey(p)]: e.target.value })} />
              {!cricket && <LetterboxdLink pick={p} />}
            </Field>
          ))}
          <Button size="lg" className="h-12 rounded-xl text-base" onClick={submit}>Show results</Button>
          <Button variant="ghost" className="h-11 rounded-xl" onClick={() => commit(() => { r.status = "picking"; })}>Back to picks</Button>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
