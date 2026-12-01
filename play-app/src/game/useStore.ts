import { useCallback, useReducer } from "react";
import { loadState, saveState } from "./store";
import type { SavedState } from "./types";

const loaded = loadState();
const ST: SavedState = loaded.state;
let saveOk = loaded.ok;

/** The saved games, plus `commit` to change them: mutate, save to the phone, re-render. */
export function useStore() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const commit = useCallback((change: (s: SavedState) => void) => {
    change(ST);
    saveOk = saveState(ST);
    bump();
  }, []);
  return { st: ST, saveOk, commit };
}
