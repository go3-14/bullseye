import type { StatType } from "@/lib/types";
import { getDb } from "./db";
import type { SessionRow } from "./session";

export interface MemberView {
  id: string;
  name: string;
  isHost: boolean;
}

export interface EntryView {
  selectionId: string;
  participantId: string;
  participantName: string;
  playerName: string;
  hasGuess: boolean;
  /** Visible only to its owner before reveal, and to everyone after. */
  guess: number | null;
  // Present only once the round is revealed.
  actual?: number;
  breakdown?: { test: number; odi: number; t20i: number };
  source?: string;
  isManual?: boolean;
  cutoffDate?: string;
  absDifference?: number;
  placement?: number;
  points?: number;
  exact?: boolean;
}

export interface RoundView {
  id: string;
  number: number;
  statType: StatType;
  status: "open" | "locked" | "revealed";
  entries: EntryView[];
}

export interface LeaderboardRow {
  participantId: string;
  name: string;
  points: number;
  rounds: number;
  exact: number;
  wins: number;
}

export interface SessionView {
  session: SessionRow;
  me: { id: string; isHost: boolean };
  members: MemberView[];
  exclusions: { playerId: string; name: string }[];
  rounds: RoundView[];
  leaderboard: LeaderboardRow[];
}

type Row = Record<string, unknown>;
const one = <T>(v: unknown): T | null => (Array.isArray(v) ? ((v[0] as T) ?? null) : ((v as T) ?? null));

export async function loadSessionView(
  session: SessionRow,
  me: { id: string; isHost: boolean },
): Promise<SessionView> {
  const db = getDb();
  const [membersQ, exclusionsQ, roundsQ, selectionsQ] = await Promise.all([
    db.from("session_participants").select("participant_id, is_host, joined_at, participants(display_name)").eq("session_id", session.id).order("joined_at"),
    db.from("session_exclusions").select("player_id, players(canonical_name)").eq("session_id", session.id),
    db.from("rounds").select("id, round_number, stat_type, status").eq("session_id", session.id).order("round_number"),
    db.from("selections").select("id, round_id, participant_id, snapshot_id, players(canonical_name)").eq("session_id", session.id).order("selected_at"),
  ]);
  for (const q of [membersQ, exclusionsQ, roundsQ, selectionsQ]) if (q.error) throw q.error;

  const members: MemberView[] = (membersQ.data as Row[]).map((r) => ({
    id: r.participant_id as string,
    name: one<{ display_name: string }>(r.participants)?.display_name ?? "?",
    isHost: Boolean(r.is_host),
  }));
  const nameOf = new Map(members.map((m) => [m.id, m.name]));

  const exclusions = (exclusionsQ.data as Row[])
    .map((r) => ({
      playerId: r.player_id as string,
      name: one<{ canonical_name: string }>(r.players)?.canonical_name ?? "?",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const selections = selectionsQ.data as Row[];
  const revealedIds = new Set(
    (roundsQ.data as Row[]).filter((r) => r.status === "revealed").map((r) => r.id as string),
  );
  const revealedSelections = selections.filter((s) => revealedIds.has(s.round_id as string));

  const guessByEntry = new Map<string, number>();
  if (selections.length) {
    const { data, error } = await db
      .from("guesses")
      .select("selection_id, value")
      .in("selection_id", selections.map((s) => s.id as string));
    if (error) throw error;
    for (const g of (data ?? []) as Row[]) guessByEntry.set(g.selection_id as string, g.value as number);
  }

  const scoreBySelection = new Map<string, Row>();
  const snapById = new Map<string, Row>();
  if (revealedSelections.length) {
    const [scores, snaps] = await Promise.all([
      db.from("scores").select("selection_id, abs_difference, placement, points").in("round_id", [...revealedIds]),
      db
        .from("stat_snapshots")
        .select("id, test_value, odi_value, t20i_value, total_value, source, is_manual, cutoff_date")
        .in("id", revealedSelections.map((s) => s.snapshot_id as string)),
    ]);
    if (scores.error) throw scores.error;
    if (snaps.error) throw snaps.error;
    for (const s of (scores.data ?? []) as Row[]) scoreBySelection.set(s.selection_id as string, s);
    for (const s of (snaps.data ?? []) as Row[]) snapById.set(s.id as string, s);
  }

  const rounds: RoundView[] = (roundsQ.data as Row[]).map((r) => {
    const revealed = r.status === "revealed";
    const entries: EntryView[] = selections
      .filter((s) => s.round_id === r.id)
      .map((s) => {
        const selectionId = s.id as string;
        const participantId = s.participant_id as string;
        const guess = guessByEntry.get(selectionId);
        const entry: EntryView = {
          selectionId,
          participantId,
          participantName: nameOf.get(participantId) ?? "?",
          playerName: one<{ canonical_name: string }>(s.players)?.canonical_name ?? "?",
          hasGuess: guess !== undefined,
          guess: guess !== undefined && (revealed || participantId === me.id) ? guess : null,
        };
        if (revealed) {
          const snap = snapById.get(s.snapshot_id as string);
          const score = scoreBySelection.get(selectionId);
          if (snap) {
            entry.actual = snap.total_value as number;
            entry.breakdown = {
              test: snap.test_value as number,
              odi: snap.odi_value as number,
              t20i: snap.t20i_value as number,
            };
            entry.source = snap.source as string;
            entry.isManual = Boolean(snap.is_manual);
            entry.cutoffDate = snap.cutoff_date as string;
          }
          if (score) {
            entry.absDifference = score.abs_difference as number;
            entry.placement = score.placement as number;
            entry.points = score.points as number;
            entry.exact = score.abs_difference === 0;
          }
        }
        return entry;
      });
    if (revealed) entries.sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99));
    return {
      id: r.id as string,
      number: r.round_number as number,
      statType: r.stat_type as StatType,
      status: r.status as RoundView["status"],
      entries,
    };
  });

  const board = new Map<string, LeaderboardRow>(
    members.map((m) => [m.id, { participantId: m.id, name: m.name, points: 0, rounds: 0, exact: 0, wins: 0 }]),
  );
  for (const round of rounds) {
    if (round.status !== "revealed") continue;
    for (const e of round.entries) {
      const row = board.get(e.participantId);
      if (!row || e.points === undefined) continue;
      row.points += e.points;
      row.rounds += 1;
      if (e.exact) row.exact += 1;
      if (e.placement === 1) row.wins += 1;
    }
  }
  const leaderboard = [...board.values()].sort(
    (a, b) => b.points - a.points || b.exact - a.exact || a.name.localeCompare(b.name),
  );

  return { session, me, members, exclusions, rounds, leaderboard };
}
