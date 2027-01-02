import { useEffect } from "react";

/** How bright the background is, 0 to 1. Kept outside React because only the canvas reads it, every frame. */
let level = 0.8;
export const lightLevel = () => level;

/** Sets the lights while a screen is showing; the next screen sets its own. */
export function useLight(value: number) {
  useEffect(() => { level = value; }, [value]);
}
