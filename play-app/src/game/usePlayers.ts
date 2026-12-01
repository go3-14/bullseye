import { useEffect, useState } from "react";
import { parsePlayers, type PlayerDb } from "./data";

export type PlayersState = { status: "loading" } | { status: "failed" } | { status: "ready"; db: PlayerDb };

let cache: Promise<PlayerDb> | null = null;

export function usePlayers(): PlayersState {
  const [s, setS] = useState<PlayersState>({ status: "loading" });
  useEffect(() => {
    cache ??= fetch("players.json").then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json().then(parsePlayers);
    });
    let live = true;
    cache.then(
      (db) => live && setS({ status: "ready", db }),
      () => { cache = null; if (live) setS({ status: "failed" }); },
    );
    return () => { live = false; };
  }, []);
  return s;
}
