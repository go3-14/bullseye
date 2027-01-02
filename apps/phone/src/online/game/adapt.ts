import type { RoomView, RoundView } from "@cricket/shared";
import type { ResultRow } from "@/game/rules";
import type { Game, Pick, Round } from "@/game/types";

/** The one-phone game's shapes, filled from an online room, so both modes draw the same cards. */
export function toRound(r: RoundView): Round {
  const picks: Record<string, Pick[]> = {};
  for (const pid of r.order) picks[pid] = (r.picks[pid] ?? []).map((p) => ({ name: p.name, total: p.total ?? null, parts: p.parts, src: p.src, asof: p.asof }));
  return { no: r.no, stat: r.stat, target: r.target, order: r.order, picks, status: r.results ? "done" : "picking" };
}

/** Players keep their room order, which gives each the same colour on every screen. */
export function toGame(room: RoomView): Game {
  return {
    id: room.gameId, kind: "cricket", name: room.code, created: 0, n: room.settings.picks,
    players: room.players.map(({ id, name }) => ({ id, name })), rounds: room.round ? [toRound(room.round)] : [],
  };
}

/** The server's results as they stand: it decides the winners and the order. */
export function toRows(room: RoomView, r: RoundView): ResultRow[] {
  const { picks } = toRound(r);
  return (r.results ?? []).map((x) => {
    const p = room.players.find((q) => q.id === x.pid);
    return { ...x, name: p ? p.name + (p.status === "away" ? " (away)" : "") : "?", picks: picks[x.pid] ?? [], abs: Math.abs(x.diff) };
  });
}
