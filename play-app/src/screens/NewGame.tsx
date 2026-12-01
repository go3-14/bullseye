import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AppBar } from "@/components/AppBar";

export function NewGame({ onCancel, onCreate }: { onCancel: () => void; onCreate: (name: string, players: string[], n: number) => void }) {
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
      <AppBar title="New game" onBack={onCancel} backLabel="Cancel" />
      <Card className="gap-5 py-5">
        <CardContent className="flex flex-col gap-5 px-4">
          <div className="grid gap-2">
            <Label htmlFor="gname">Game name <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="gname" className="h-11 text-base" value={name} maxLength={40} placeholder="Saturday night" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pname">Players</Label>
            <div className="flex gap-2">
              <Input
                id="pname" className="h-11 text-base" value={player} maxLength={24} placeholder="Name" autoComplete="off"
                onChange={(e) => setPlayer(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
              />
              <Button variant="secondary" className="h-11 px-4" onClick={add}>Add</Button>
            </div>
            {players.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {players.map((p, i) => (
                  <Badge key={p} variant="secondary" className="h-9 gap-1 rounded-full pr-1 pl-3 text-sm">
                    {p}
                    <button
                      className="hover:bg-background/60 relative grid size-7 place-items-center rounded-full after:absolute after:-inset-2"
                      aria-label={`Remove ${p}`}
                      onClick={() => setPlayers(players.filter((_, j) => j !== i))}
                    >
                      <X className="size-3.5" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label>Cricketers each</Label>
              <p className="text-muted-foreground mt-1 text-sm">picked by every player per round</p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border p-1">
              <Button variant="ghost" size="icon" className="size-11" aria-label="Fewer" disabled={n <= 1} onClick={() => setN(n - 1)}><Minus /></Button>
              <span className="w-8 text-center text-xl font-semibold tabular-nums" aria-live="polite">{n}</span>
              <Button variant="ghost" size="icon" className="size-11" aria-label="More" disabled={n >= 6} onClick={() => setN(n + 1)}><Plus /></Button>
            </div>
          </div>
        </CardContent>
      </Card>
      <Button size="lg" className="mt-4 h-12 w-full text-base" onClick={create}>Create game</Button>
    </>
  );
}
