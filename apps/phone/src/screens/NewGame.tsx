import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { AppBar } from "@/components/AppBar";
import { Chip } from "@/components/Chip";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { KINDS } from "@/game/metrics";
import type { GameKind } from "@/game/types";

export function NewGame({ kind, onCancel, onCreate }: { kind: GameKind; onCancel: () => void; onCreate: (name: string, players: string[], n: number) => void }) {
  const { one } = KINDS[kind];
  const [name, setName] = useState("");
  const [player, setPlayer] = useState("");
  const [players, setPlayers] = useState<string[]>([]);
  const [n, setN] = useState(3);

  const add = (): string[] | null => {
    const p = player.trim().slice(0, 24);
    if (!p) return players;
    if (players.some((x) => x.toLowerCase() === p.toLowerCase())) {
      toast.error("That name is already added.");
      return null;
    }
    const next = [...players, p];
    setPlayers(next);
    setPlayer("");
    return next;
  };
  const create = () => {
    const all = add();
    if (!all) return;
    if (all.length < 2) return void toast.error("Add at least two players.");
    onCreate(name, all, n);
  };

  return (
    <>
      <AppBar title={`New ${kind === "movies" ? "movie" : "cricket"} game`} onBack={onCancel} backLabel="Cancel" />
      <FieldGroup className="gap-7">
        <Field>
          <FieldLabel htmlFor="pname">Who's playing?</FieldLabel>
          <InputGroup className="bg-card h-12 rounded-none">
            <InputGroupInput id="pname" className="pl-4 text-base md:text-base" value={player} maxLength={24} placeholder="Name" autoComplete="off"
              onChange={(e) => setPlayer(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="sm" variant="secondary" className="relative h-9 after:absolute after:-inset-1 rounded-none px-4" onClick={add}>Add</InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {players.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {players.map((p, i) => (
                <Chip key={p} label={p} className="gap-2 pl-1" onRemove={() => setPlayers(players.filter((_, j) => j !== i))}>
                  <span className="inline-flex items-center gap-2">
                    <PlayerAvatar name={p} index={i} className="size-7" /> {p}
                  </span>
                </Chip>
              ))}
            </div>
          ) : (
            <FieldDescription>Add at least two names.</FieldDescription>
          )}
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle id="each-label">{kind === "movies" ? "Movies" : "Cricketers"} each</FieldTitle>
            <FieldDescription>Picked by every player, every round.</FieldDescription>
          </FieldContent>
          <div className="bg-card flex items-center gap-1 rounded-none border p-1" role="group" aria-labelledby="each-label">
            <Button variant="ghost" size="icon" className="size-11 rounded-none" aria-label="Fewer" disabled={n <= 1} onClick={() => setN(n - 1)}><Minus /></Button>
            <span className="font-display w-8 text-center text-2xl font-bold tabular-nums" aria-live="polite">{n}</span>
            <Button variant="ghost" size="icon" className="size-11 rounded-none" aria-label="More" disabled={n >= 6} onClick={() => setN(n + 1)}><Plus /></Button>
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor="gname">Game name (optional)</FieldLabel>
          <Input id="gname" className="bg-card h-11" value={name} maxLength={40} placeholder={`Saturday ${one} night`} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button size="lg" className="h-14 w-full rounded-none text-lg" onClick={create}>Create game</Button>
      </FieldGroup>
    </>
  );
}
