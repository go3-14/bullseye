import { useEffect, useState } from "react";
import { disarmFlip, flipView, flipWait, isArmed, lastStep, type FlipView } from "./flip";
import { useLight } from "./light";

export interface Flip extends FlipView {
  /** The current card was turned by a tap, so it turns at once. */
  tapped: boolean;
  /** Turn the card now, or move to the next one if it is already up. */
  tap: () => void;
  skip: () => void;
}

/** Runs the reveal for a round of `cards` picks. `round` is the key given to `armFlip` during picking. */
export function useFlip(round: string, cards: number): Flip {
  const [step, setStep] = useState(() => (isArmed(round) ? 0 : lastStep(cards)));
  const [tapped, setTapped] = useState(false);
  const view = flipView(step, cards);
  useLight(view.tense ? 0.2 : view.done ? 1 : 0.7);

  useEffect(() => {
    const wait = flipWait(step, cards);
    if (wait === null) { disarmFlip(round); return; }
    const t = setTimeout(() => { setTapped(false); setStep(step + 1); }, wait);
    return () => clearTimeout(t);
  }, [step, cards, round]);

  return {
    ...view,
    tapped,
    tap: () => { if (!view.done) { setTapped(true); setStep(step + 1); } },
    skip: () => setStep(lastStep(cards)),
  };
}
