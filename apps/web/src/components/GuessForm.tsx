"use client";

import { useState } from "react";
import { submitGuess } from "@/app/actions";
import { formatNumber, STAT_LABEL } from "@/lib/format";
import type { StatType } from "@/lib/types";
import { useRunAction } from "./useRunAction";

interface Props {
  code: string;
  playerName: string;
  stat: StatType;
  currentGuess: number | null;
}

export default function GuessForm({ code, playerName, stat, currentGuess }: Props) {
  const { run, error, pending } = useRunAction();
  const [value, setValue] = useState(currentGuess === null ? "" : String(currentGuess));
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        run(() => submitGuess({ code, value }), () => setSaved(true));
      }}
    >
      <div>
        <div className="muted">{STAT_LABEL[stat].toUpperCase()}</div>
        <div className="big">{playerName}</div>
        <p className="muted">What do you think their international career total is?</p>
      </div>
      <div>
        <label htmlFor="guess">Your guess</label>
        <input
          id="guess"
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          placeholder="e.g. 27,000"
          required
        />
      </div>
      <button type="submit" disabled={pending}>
        {currentGuess === null ? "Submit guess" : "Update guess"}
      </button>
      {currentGuess !== null && !saved && (
        <p className="muted">Your current guess: {formatNumber(currentGuess)}. It stays hidden until the reveal.</p>
      )}
      {saved && <p className="notice" role="status">Guess saved. The actual total stays hidden until reveal.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
