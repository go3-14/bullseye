import type { Game, Pick, Round, Stat } from "./types";

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const fmt = (n: number) => Number(n).toLocaleString("en-GB");
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const STAT: Record<Stat, string> = { runs: "Runs", wickets: "Wickets" };

/** "12,000" -> 12000; anything that isn't a whole number -> null. */
export const toInt = (s: unknown): number | null => {
  const t = String(s ?? "").replace(/[,\s]/g, "");
  return /^\d+$/.test(t) && t.length < 9 ? Number(t) : null;
};

export const lastRound = (g: Game): Round | null => (g.rounds.length ? g.rounds[g.rounds.length - 1]! : null);
export const pname = (g: Game, pid: string) => g.players.find((p) => p.id === pid)?.name ?? "?";
export const slots = (r: Round, pid: string): Pick[] => (r.picks[pid] ??= []);

/** Every cricketer picked in this game, in any round (lower-cased name -> player id): no repeats in a game. */
export function takenIn(g: Game): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of g.rounds) for (const [pid, picks] of Object.entries(r.picks)) for (const p of picks) m.set(p.name.toLowerCase(), pid);
  return m;
}

export const isFull = (g: Game, r: Round) => r.order.every((pid) => slots(r, pid).length >= g.n);

/** Free picking: the selected player, if they still have an empty slot; else the first who does. */
export function pickerFor(g: Game, r: Round, selected: string | null): string | null {
  const open = r.order.filter((pid) => slots(r, pid).length < g.n);
  if (!open.length) return null;
  return selected && open.includes(selected) ? selected : open[0]!;
}

export function nextOpenAfter(g: Game, r: Round, pid: string): string | null {
  const i = r.order.indexOf(pid);
  for (let k = 1; k <= r.order.length; k++) {
    const q = r.order[(i + k) % r.order.length]!;
    if (slots(r, q).length < g.n) return q;
  }
  return null;
}

export const pickValue = (p: Pick) => (p.fix != null ? p.fix : p.total);
export const needsTotals = (r: Round) => Object.values(r.picks).flat().filter((p) => p.manual && p.total == null);

export interface ResultRow {
  pid: string;
  name: string;
  picks: Pick[];
  total: number;
  diff: number;
  abs: number;
  win: boolean;
}

/** Closest to the target wins; ties share the win. Sorted closest first. */
export function results(g: Game, r: Round): ResultRow[] {
  const rows = r.order.map((pid) => {
    const picks = r.picks[pid] ?? [];
    const total = sum(picks.map((p) => pickValue(p) ?? 0));
    return { pid, name: pname(g, pid), picks, total, diff: total - r.target, abs: Math.abs(total - r.target), win: false };
  });
  const best = Math.min(...rows.map((x) => x.abs));
  rows.forEach((x) => (x.win = x.abs === best));
  return rows.sort((a, b) => a.abs - b.abs);
}

export function scoreboard(g: Game) {
  const s = new Map(g.players.map((p) => [p.id, { pid: p.id, name: p.name, wins: 0 }]));
  for (const r of g.rounds) if (r.status === "done") for (const x of results(g, r)) if (x.win) { const e = s.get(x.pid); if (e) e.wins++; }
  return [...s.values()].sort((a, b) => b.wins - a.wins);
}

export function newGame(name: string, players: string[], n: number, existing: number): Game {
  return { id: uid(), name: name.trim() || `Game ${existing + 1}`, created: Date.now(), n, players: players.map((p) => ({ id: uid(), name: p })), rounds: [] };
}

/** Start the next round; the first picker rotates each round. */
export function startRound(g: Game, stat: Stat, target: number): Round {
  const k = g.rounds.length % g.players.length;
  const order = [...g.players.slice(k), ...g.players.slice(0, k)].map((p) => p.id);
  const r: Round = { no: g.rounds.length + 1, stat, target, order, picks: Object.fromEntries(order.map((id) => [id, []])), status: "picking" };
  g.rounds.push(r);
  return r;
}

export function randomTarget(stat: Stat, n: number, rand = Math.random): number {
  const per = stat === "runs" ? 3000 + rand() * 7000 : 100 + rand() * 350;
  const step = stat === "runs" ? 100 : 10;
  return Math.round((per * n) / step) * step;
}
