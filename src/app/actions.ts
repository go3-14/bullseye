"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { scoreJudged } from "@/lib/scoring";
import { generateJoinCode, isValidCode, normaliseCode, parseGuess } from "@/lib/format";
import type { StatType } from "@/lib/types";
import { getDb } from "@/server/db";
import { getMember, getSessionByCode, rememberParticipant, type Member } from "@/server/session";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isStat = (v: unknown): v is StatType => v === "runs" || v === "wickets";
const clean = (v: string, max: number): string => v.trim().replace(/\s+/g, " ").slice(0, max);

function dbError(e: { message: string }): { ok: false; error: string } {
  console.error(e);
  return fail("Something went wrong. Please try again.");
}

async function requireMember(code: string): Promise<Member | { ok: false; error: string }> {
  const m = await getMember(normaliseCode(code));
  return m ?? fail("You are not part of this session.");
}

const isFailure = (v: unknown): v is { ok: false; error: string } =>
  typeof v === "object" && v !== null && "ok" in v && (v as { ok: unknown }).ok === false;

async function addParticipant(sessionId: string, name: string, isHost: boolean) {
  const db = getDb();
  const { data: existing, error: e1 } = await db
    .from("session_participants")
    .select("participants(display_name)")
    .eq("session_id", sessionId);
  if (e1) return dbError(e1);
  const taken = (existing ?? []).some((r) => {
    const p = r.participants as unknown as { display_name: string } | null;
    return p?.display_name.toLowerCase() === name.toLowerCase();
  });
  if (taken) return fail("That name is already taken in this session.");

  const { data: p, error: e2 } = await db
    .from("participants")
    .insert({ display_name: name })
    .select("id")
    .single();
  if (e2 || !p) return dbError(e2 ?? { message: "no participant" });
  const { error: e3 } = await db
    .from("session_participants")
    .insert({ session_id: sessionId, participant_id: p.id, is_host: isHost });
  if (e3) return dbError(e3);
  return { ok: true as const, participantId: p.id as string };
}

export async function createSession(input: {
  sessionName: string;
  hostName: string;
  statType: string;
}): Promise<ActionResult<{ code: string }>> {
  const sessionName = clean(input.sessionName, 60);
  const hostName = clean(input.hostName, 30);
  if (!sessionName) return fail("Give the session a name.");
  if (!hostName) return fail("Enter your name.");
  if (!isStat(input.statType)) return fail("Choose runs or wickets.");

  const db = getDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateJoinCode((max) => randomInt(max));
    const { data, error } = await db
      .from("sessions")
      .insert({ name: sessionName, join_code: code, stat_type: input.statType })
      .select("id")
      .single();
    if (error?.code === "23505") continue; // join code collision, retry
    if (error || !data) return dbError(error ?? { message: "no session" });
    const added = await addParticipant(data.id as string, hostName, true);
    if (!added.ok) return added;
    await rememberParticipant(code, added.participantId);
    return { ok: true, code };
  }
  return fail("Could not create a session. Please try again.");
}

export async function joinSession(input: {
  code: string;
  name: string;
}): Promise<ActionResult<{ code: string }>> {
  const code = normaliseCode(input.code);
  const name = clean(input.name, 30);
  if (!isValidCode(code)) return fail("Enter the 6 character session code.");
  if (!name) return fail("Enter your name.");
  const session = await getSessionByCode(code);
  if (!session) return fail("No session found with that code.");
  if (session.status === "completed") return fail("That session has finished.");

  const existing = await getMember(code);
  if (existing) return { ok: true, code };
  const added = await addParticipant(session.id, name, false);
  if (!added.ok) return added;
  await rememberParticipant(code, added.participantId);
  revalidatePath(`/s/${code}`);
  return { ok: true, code };
}

export interface PlayerHit {
  id: string;
  name: string;
  status: "available" | "selected" | "excluded";
  total: number;
}

/** Search cricketers who have a statistic for the given stat, with their session status. */
export async function searchPlayers(input: {
  code: string;
  query: string;
  stat: string;
}): Promise<ActionResult<{ players: PlayerHit[] }>> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!isStat(input.stat)) return fail("Invalid statistic.");
  const q = input.query.trim().replace(/[%_,()]/g, " ").slice(0, 40);
  if (q.length < 2) return { ok: true, players: [] };

  const db = getDb();
  const { data: found, error } = await db
    .from("players")
    .select("id, canonical_name")
    .ilike("canonical_name", `%${q}%`)
    .order("canonical_name")
    .limit(40);
  if (error) return dbError(error);
  const ids = (found ?? []).map((p) => p.id as string);
  if (ids.length === 0) return { ok: true, players: [] };

  const [snaps, sel, exc] = await Promise.all([
    db.from("latest_stat_snapshots").select("player_id, total_value").eq("stat_type", input.stat).in("player_id", ids),
    db.from("selections").select("player_id").eq("session_id", m.session.id).in("player_id", ids),
    db.from("session_exclusions").select("player_id").eq("session_id", m.session.id).in("player_id", ids),
  ]);
  if (snaps.error) return dbError(snaps.error);
  if (sel.error) return dbError(sel.error);
  if (exc.error) return dbError(exc.error);

  const total = new Map((snaps.data ?? []).map((s) => [s.player_id as string, s.total_value as number]));
  const selected = new Set((sel.data ?? []).map((s) => s.player_id as string));
  const excluded = new Set((exc.data ?? []).map((s) => s.player_id as string));

  const players: PlayerHit[] = (found ?? [])
    .filter((p) => total.has(p.id as string))
    .slice(0, 20)
    .map((p) => ({
      id: p.id as string,
      name: p.canonical_name as string,
      total: total.get(p.id as string)!,
      status: excluded.has(p.id as string) ? "excluded" : selected.has(p.id as string) ? "selected" : "available",
    }));
  return { ok: true, players };
}

export async function excludePlayer(input: { code: string; playerId: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!m.isHost) return fail("Only the host can manage exclusions.");
  const db = getDb();
  const { data: taken, error: e1 } = await db
    .from("selections")
    .select("id")
    .eq("session_id", m.session.id)
    .eq("player_id", input.playerId)
    .maybeSingle();
  if (e1) return dbError(e1);
  if (taken) return fail("That cricketer has already been selected, so they can't be excluded.");
  const { error } = await db
    .from("session_exclusions")
    .upsert({ session_id: m.session.id, player_id: input.playerId }, { onConflict: "session_id,player_id" });
  if (error) return dbError(error);
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

export async function unexcludePlayer(input: { code: string; playerId: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!m.isHost) return fail("Only the host can manage exclusions.");
  const { error } = await getDb()
    .from("session_exclusions")
    .delete()
    .eq("session_id", m.session.id)
    .eq("player_id", input.playerId);
  if (error) return dbError(error);
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

export async function startRound(input: { code: string; statType: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!m.isHost) return fail("Only the host can start a round.");
  if (m.session.status === "completed") return fail("This session has finished.");
  if (!isStat(input.statType)) return fail("Choose runs or wickets.");

  const db = getDb();
  const { data: rounds, error: e1 } = await db
    .from("rounds")
    .select("round_number, status")
    .eq("session_id", m.session.id)
    .order("round_number", { ascending: false })
    .limit(1);
  if (e1) return dbError(e1);
  const last = rounds?.[0];
  if (last && last.status !== "revealed") return fail("Reveal the current round first.");

  const { count } = await db
    .from("session_participants")
    .select("participant_id", { count: "exact", head: true })
    .eq("session_id", m.session.id);
  if ((count ?? 0) < 2) return fail("Wait for at least one friend to join.");

  const { error: e2 } = await db.from("rounds").insert({
    session_id: m.session.id,
    round_number: ((last?.round_number as number | undefined) ?? 0) + 1,
    stat_type: input.statType,
  });
  if (e2) return dbError(e2);
  if (m.session.status === "setup") {
    await db.from("sessions").update({ status: "active", started_at: new Date().toISOString() }).eq("id", m.session.id);
  }
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

async function openRound(sessionId: string) {
  const { data, error } = await getDb()
    .from("rounds")
    .select("id, stat_type, status")
    .eq("session_id", sessionId)
    .order("round_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; stat_type: StatType; status: string } | null;
}

export async function selectPlayer(input: { code: string; playerId: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  const round = await openRound(m.session.id);
  if (!round || round.status !== "open") return fail("There is no open round to pick for.");

  const db = getDb();
  const { data: snap, error: e1 } = await db
    .from("latest_stat_snapshots")
    .select("id")
    .eq("player_id", input.playerId)
    .eq("stat_type", round.stat_type)
    .maybeSingle();
  if (e1) return dbError(e1);
  if (!snap) return fail("We have no statistics for that cricketer.");

  const { error } = await db.from("selections").insert({
    session_id: m.session.id,
    round_id: round.id,
    participant_id: m.participantId,
    player_id: input.playerId,
    snapshot_id: snap.id,
  });
  if (error) {
    if (error.code === "23505" && error.message.includes("selections_one_player_per_session")) {
      return fail("Player unavailable: already selected in this session.");
    }
    if (error.code === "23505") return fail("You have already picked a cricketer this round.");
    if (error.code === "23514") return fail("That cricketer is excluded from this session.");
    return dbError(error);
  }
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

export async function submitGuess(input: { code: string; value: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  const value = parseGuess(input.value);
  if (value === null) return fail("Enter a whole number, zero or more.");
  const round = await openRound(m.session.id);
  if (!round || round.status !== "open") return fail("This round is locked.");

  const db = getDb();
  const { data: sel, error: e1 } = await db
    .from("selections")
    .select("id")
    .eq("round_id", round.id)
    .eq("participant_id", m.participantId)
    .maybeSingle();
  if (e1) return dbError(e1);
  if (!sel) return fail("Pick a cricketer first.");
  const { error } = await db
    .from("guesses")
    .upsert(
      { selection_id: sel.id, value, updated_at: new Date().toISOString() },
      { onConflict: "selection_id" },
    );
  if (error) return dbError(error);
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

/** Lock the open round, score it, and reveal the results. */
export async function revealRound(input: { code: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!m.isHost) return fail("Only the host can reveal results.");
  const round = await openRound(m.session.id);
  if (!round || round.status !== "open") return fail("There is no open round.");

  const db = getDb();
  // Atomically lock: only one caller can move open -> locked.
  const { data: locked, error: e0 } = await db
    .from("rounds")
    .update({ status: "locked" })
    .eq("id", round.id)
    .eq("status", "open")
    .select("id");
  if (e0) return dbError(e0);
  if (!locked?.length) return fail("This round was already revealed.");

  const unlock = () => db.from("rounds").update({ status: "open" }).eq("id", round.id);

  const { data: sels, error: e1 } = await db
    .from("selections")
    .select("id, participant_id, snapshot_id, guesses(value)")
    .eq("round_id", round.id);
  if (e1) {
    await unlock();
    return dbError(e1);
  }

  const entries = (sels ?? []).flatMap((s) => {
    const g = s.guesses as unknown as { value: number } | { value: number }[] | null;
    const value = Array.isArray(g) ? g[0]?.value : g?.value;
    return value === undefined || value === null ? [] : [{ s, value }];
  });
  if (entries.length === 0) {
    await unlock();
    return fail("Nobody has submitted a guess yet.");
  }

  const snapIds = entries.map((e) => e.s.snapshot_id as string);
  const { data: snaps, error: e2 } = await db.from("stat_snapshots").select("id, total_value").in("id", snapIds);
  if (e2) {
    await unlock();
    return dbError(e2);
  }
  const actualBySnap = new Map((snaps ?? []).map((s) => [s.id as string, s.total_value as number]));

  const judged = entries.flatMap(({ s, value }) => {
    const actual = actualBySnap.get(s.snapshot_id as string);
    return actual === undefined
      ? []
      : [{ id: s.id as string, participantId: s.participant_id as string, value, actual }];
  });
  if (judged.length === 0) {
    await unlock();
    return fail("Missing statistics for this round.");
  }
  const ranked = scoreJudged(judged);

  const { error: e3 } = await db.from("scores").insert(
    ranked.map((r) => ({
      round_id: round.id,
      selection_id: r.id,
      participant_id: r.participantId,
      abs_difference: r.absDifference,
      placement: r.placement,
      points: r.points,
    })),
  );
  if (e3) {
    await unlock();
    return dbError(e3);
  }
  const { error: e4 } = await db.from("rounds").update({ status: "revealed" }).eq("id", round.id);
  if (e4) return dbError(e4);
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}

export async function endSession(input: { code: string }): Promise<ActionResult> {
  const m = await requireMember(input.code);
  if (isFailure(m)) return m;
  if (!m.isHost) return fail("Only the host can end the session.");
  const round = await openRound(m.session.id);
  if (round && round.status !== "revealed") return fail("Reveal the current round first.");
  const { error } = await getDb()
    .from("sessions")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", m.session.id);
  if (error) return dbError(error);
  revalidatePath(`/s/${m.session.join_code}`);
  return { ok: true };
}
