import { cookies } from "next/headers";
import { getDb } from "./db";

export interface SessionRow {
  id: string;
  name: string;
  join_code: string;
  stat_type: "runs" | "wickets";
  game_mode: "individual" | "combined";
  status: "setup" | "active" | "completed";
}

export interface Member {
  session: SessionRow;
  participantId: string;
  isHost: boolean;
}

const cookieName = (code: string) => `cg_${code}`;

export async function rememberParticipant(code: string, participantId: string): Promise<void> {
  const jar = await cookies();
  jar.set(cookieName(code), participantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function participantIdFor(code: string): Promise<string | null> {
  const jar = await cookies();
  return jar.get(cookieName(code))?.value ?? null;
}

export async function getSessionByCode(code: string): Promise<SessionRow | null> {
  const { data, error } = await getDb()
    .from("sessions")
    .select("id, name, join_code, stat_type, game_mode, status")
    .eq("join_code", code)
    .maybeSingle();
  if (error) throw error;
  return (data as SessionRow | null) ?? null;
}

/** Resolve the caller to a verified member of the session, or null. */
export async function getMember(code: string): Promise<Member | null> {
  const participantId = await participantIdFor(code);
  if (!participantId) return null;
  const session = await getSessionByCode(code);
  if (!session) return null;
  const { data, error } = await getDb()
    .from("session_participants")
    .select("is_host")
    .eq("session_id", session.id)
    .eq("participant_id", participantId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { session, participantId, isHost: Boolean(data.is_host) };
}
