import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { needsTotals, toInt } from "@/game/rules";
import type { Round } from "@/game/types";
import type { Commit } from "./shared";

export function TotalsForm({ r, commit }: { r: Round; commit: Commit }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const need = needsTotals(r);
  const submit = () => {
    for (const p of need) if (toInt(vals[p.name]) == null) return void toast.error(`Enter a total for ${p.name}.`);
    commit(() => { for (const p of need) p.total = toInt(vals[p.name]); r.status = "done"; });
  };
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-4">
        <CardTitle className="font-display text-2xl font-bold">Enter the missing totals</CardTitle>
        <CardDescription>These were added by hand. Look up each career {r.stat} total across Tests, ODIs and T20Is.</CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        <FieldGroup className="gap-4">
          {need.map((p) => (
            <Field key={p.name}>
              <FieldLabel htmlFor={`m-${p.name}`}>{p.name}</FieldLabel>
              <Input id={`m-${p.name}`} className="h-11" inputMode="numeric" value={vals[p.name] ?? ""}
                onChange={(e) => setVals({ ...vals, [p.name]: e.target.value })} />
            </Field>
          ))}
          <Button size="lg" className="h-12 rounded-full text-base" onClick={submit}>Show results</Button>
          <Button variant="ghost" className="h-11 rounded-full" onClick={() => commit(() => { r.status = "picking"; })}>Back to picks</Button>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
