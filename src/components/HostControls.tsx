"use client";

import { useState } from "react";
import { endSession, revealRound, startRound, unexcludePlayer } from "@/app/actions";
import { useRunAction } from "./useRunAction";

interface Props {
  code: string;
  /** Whether a round is currently open for picks and guesses. */
  roundOpen: boolean;
  defaultStat: "runs" | "wickets";
  canStart: boolean;
  guessCount: number;
  totalSelections: number;
}

export default function HostControls({ code, roundOpen, defaultStat, canStart, guessCount, totalSelections }: Props) {
  const { run, error, pending } = useRunAction();
  const [stat, setStat] = useState<string>(defaultStat);
  const [confirmEnd, setConfirmEnd] = useState(false);

  return (
    <div className="stack">
      {roundOpen ? (
        <>
          <p className="muted">
            {guessCount} of {totalSelections} pick{totalSelections === 1 ? "" : "s"} have a guess.
            Revealing locks guesses for everyone.
          </p>
          <button disabled={pending || guessCount === 0} onClick={() => run(() => revealRound({ code }))}>
            Lock and reveal
          </button>
        </>
      ) : (
        <>
          <div>
            <label htmlFor="next-stat">Next round statistic</label>
            <select id="next-stat" value={stat} onChange={(e) => setStat(e.target.value)}>
              <option value="runs">International runs</option>
              <option value="wickets">International wickets</option>
            </select>
          </div>
          <button disabled={pending || !canStart} onClick={() => run(() => startRound({ code, statType: stat }))}>
            Start round
          </button>
          {!canStart && <p className="muted">At least two players are needed to start.</p>}
        </>
      )}
      {!roundOpen && (
        <div>
          {confirmEnd ? (
            <div className="row">
              <button className="danger" disabled={pending} onClick={() => run(() => endSession({ code }))}>
                Yes, end session
              </button>
              <button className="secondary" onClick={() => setConfirmEnd(false)}>Cancel</button>
            </div>
          ) : (
            <button className="secondary" onClick={() => setConfirmEnd(true)}>End session</button>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function RemoveExclusion({ code, playerId, name }: { code: string; playerId: string; name: string }) {
  const { run, error, pending } = useRunAction();
  return (
    <>
      <button className="secondary" disabled={pending} onClick={() => run(() => unexcludePlayer({ code, playerId }))} aria-label={`Remove exclusion for ${name}`}>
        Remove
      </button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}
