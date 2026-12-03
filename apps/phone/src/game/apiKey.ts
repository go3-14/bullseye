import { useSyncExternalStore } from "react";

/** The user's own MDBList key, kept only on this phone. */
// Named after the game's old title; kept so saved keys still load.
const KEY = "closest-call-mdblist-key";
const listeners = new Set<() => void>();
let memory: string | null = null;

function read(): string {
  try {
    return memory ?? localStorage.getItem(KEY) ?? "";
  } catch {
    return memory ?? "";
  }
}

export function saveApiKey(value: string): void {
  memory = value.trim();
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Storage is blocked: keep it for as long as the page is open.
  }
  listeners.forEach((f) => f());
}

export function useApiKey(): string {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, read);
}
