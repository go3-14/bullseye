import { useSyncExternalStore } from "react";

/** The phone's light/dark preference, live. */
const query = () => window.matchMedia("(prefers-color-scheme: dark)");

export function applyColorScheme() {
  const set = () => document.documentElement.classList.toggle("dark", query().matches);
  set();
  query().addEventListener("change", set);
}

export function useColorScheme(): "light" | "dark" {
  return useSyncExternalStore(
    (cb) => {
      const q = query();
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => (query().matches ? "dark" : "light"),
  );
}
