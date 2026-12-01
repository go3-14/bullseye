"use client";

import { useEffect, useState } from "react";
import { excludePlayer, searchPlayers, selectPlayer, type PlayerHit } from "@/app/actions";
import { useRunAction } from "./useRunAction";

interface Props {
  code: string;
  stat: "runs" | "wickets";
  /** "select": pick for yourself. "exclude": host removes from the pool. */
  mode: "select" | "exclude";
}

const STATUS_LABEL = { available: "Available", selected: "Already selected", excluded: "Excluded" } as const;

export default function PlayerSearch({ code, stat, mode }: Props) {
  const { run, error, pending } = useRunAction();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await searchPlayers({ code, query, stat });
        if (cancelled) return;
        if (res.ok) {
          setHits(res.players);
          setSearchError(null);
        } else setSearchError(res.error);
      } catch {
        if (!cancelled) setSearchError("Search failed. Please try again.");
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, code, stat, version]);

  const act = (p: PlayerHit) =>
    run(
      () => (mode === "select" ? selectPlayer({ code, playerId: p.id }) : excludePlayer({ code, playerId: p.id })),
      () => {
        setVersion((v) => v + 1);
        if (mode === "select") setQuery("");
      },
    );

  return (
    <div className="stack">
      <div>
        <label htmlFor={`search-${mode}`}>
          {mode === "select" ? "Search cricketers" : "Search cricketers to exclude"}
        </label>
        <input
          id={`search-${mode}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Kohli"
          autoComplete="off"
        />
      </div>
      {searchError && <p className="error" role="alert">{searchError}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {query.trim().length >= 2 && hits.length === 0 && !searchError && (
        <p className="muted">No cricketers found with {stat} data. Names follow scorecards, e.g. &quot;V Kohli&quot;.</p>
      )}
      <ul className="list">
        {hits.map((p) => (
          <li key={p.id} className="row between">
            <div>
              <div>{p.name}</div>
              <div className="row">
                <span className={`pill ${p.status}`}>{STATUS_LABEL[p.status]}</span>
              </div>
            </div>
            <button
              className={mode === "exclude" ? "danger" : undefined}
              disabled={pending || p.status !== "available"}
              onClick={() => act(p)}
              aria-label={`${mode === "select" ? "Pick" : "Exclude"} ${p.name}`}
            >
              {mode === "select" ? "Pick" : "Exclude"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
