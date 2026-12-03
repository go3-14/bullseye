import { useEffect, useState } from "react";
import { MdbError, PROBLEMS, searchFilms, type Film } from "@/game/mdblist";

export type FilmSearch =
  | { status: "idle" } | { status: "searching" }
  | { status: "done"; films: Film[] } | { status: "failed"; message: string };

const cache = new Map<string, Film[]>();

/** Searches once typing pauses, and remembers answers, to spare the daily request allowance. */
export function useFilmSearch(query: string, key: string): FilmSearch {
  const q = query.trim().replace(/\s+/g, " ").toLowerCase();
  const [state, setState] = useState<{ q: string; result: FilmSearch }>({ q: "", result: { status: "idle" } });
  const ready = q.length >= 2 && !!key;
  useEffect(() => {
    if (!ready || cache.has(q)) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      searchFilms(q, key, stop.signal).then(
        (films) => { cache.set(q, films); setState({ q, result: { status: "done", films } }); },
        (e) => { if (!stop.signal.aborted) setState({ q, result: { status: "failed", message: e instanceof MdbError ? e.message : PROBLEMS.other } }); },
      );
    }, 450);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q, key, ready]);

  if (!ready) return { status: "idle" };
  const known = cache.get(q);
  if (known) return { status: "done", films: known };
  return state.q === q ? state.result : { status: "searching" };
}
