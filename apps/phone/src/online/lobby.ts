import type { PlayerView, Settings } from "@cricket/shared";

/** Why the host can't start yet, or null when the game can begin. */
export function startProblem(players: PlayerView[]): string | null {
  const connected = players.filter((p) => p.status === "on").length;
  return connected >= 2 ? null : "Two or more players need to be connected to start.";
}

export function timerLabel(timer: Settings["timer"]): string {
  switch (timer) {
    case null: return "No limit";
    case 60: return "1 minute";
    case 120: return "2 minutes";
    default: return `${timer} seconds`;
  }
}

export function playerMark(p: PlayerView, host: string): string | null {
  if (p.id === host) return "Host";
  if (p.status === "dropped") return "Dropped";
  if (p.status === "away") return "Left";
  return null;
}
