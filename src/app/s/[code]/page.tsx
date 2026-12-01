import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import GuessForm from "@/components/GuessForm";
import HostControls, { RemoveExclusion } from "@/components/HostControls";
import { JoinSessionForm } from "@/components/HomeForms";
import PlayerSearch from "@/components/PlayerSearch";
import { formatNumber, isValidCode, normaliseCode, STAT_LABEL } from "@/lib/format";
import { getMember, getSessionByCode } from "@/server/session";
import { loadSessionView, type EntryView, type RoundView } from "@/server/view";

export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normaliseCode((await params).code);
  const session = isValidCode(code) ? await getSessionByCode(code) : null;
  if (!session) {
    return (
      <>
        <h1>Session not found</h1>
        <p className="muted">Check the code and try again.</p>
        <Link href="/">Back to home</Link>
      </>
    );
  }

  const member = await getMember(code);
  if (!member) {
    return (
      <>
        <h1>{session.name}</h1>
        <JoinSessionForm initialCode={code} />
      </>
    );
  }

  const view = await loadSessionView(session, { id: member.participantId, isHost: member.isHost });
  const current = view.rounds.at(-1) ?? null;
  const open = current?.status === "open" ? current : null;
  const myEntry = open?.entries.find((e) => e.participantId === view.me.id) ?? null;
  const done = session.status === "completed";

  return (
    <>
      <AutoRefresh />
      <div className="row between wrap">
        <h1>{session.name}</h1>
        <div>
          <div className="muted">Join code</div>
          <div className="code">{session.join_code}</div>
        </div>
      </div>
      <p className="muted">
        {done ? "Session finished." : session.status === "setup" ? "Waiting to start." : "In progress."}
        {" "}You are {view.members.find((m) => m.id === view.me.id)?.name}
        {view.me.isHost ? " (host)" : ""}.
      </p>

      <section className="card">
        <h2>Players ({view.members.length})</h2>
        <ul className="list">
          {view.members.map((m) => (
            <li key={m.id}>{m.name}{m.isHost ? <span className="pill"> host</span> : null}</li>
          ))}
        </ul>
      </section>

      {open && (
        <section className="card">
          <h2>Round {open.number}: {STAT_LABEL[open.statType]}</h2>
          {myEntry ? (
            <GuessForm code={code} playerName={myEntry.playerName} stat={open.statType} currentGuess={myEntry.guess} />
          ) : (
            <>
              <p className="muted">Pick one cricketer. Nobody else can pick them for the rest of this session.</p>
              <PlayerSearch code={code} stat={open.statType} mode="select" />
            </>
          )}
          <h2 style={{ marginTop: "1.25rem" }}>Picks so far</h2>
          <PicksList round={open} />
        </section>
      )}

      {view.me.isHost && !done && (
        <section className="card">
          <h2>Host controls</h2>
          <HostControls
            code={code}
            roundOpen={Boolean(open)}
            defaultStat={session.stat_type}
            canStart={view.members.length >= 2}
            guessCount={open ? open.entries.filter((e) => e.hasGuess).length : 0}
            totalSelections={open ? open.entries.length : 0}
          />
        </section>
      )}

      {view.me.isHost && !done && (
        <section className="card">
          <h2>Excluded cricketers</h2>
          <p className="muted">Excluded cricketers can&apos;t be picked by anyone in this session.</p>
          {view.exclusions.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <ul className="list">
              {view.exclusions.map((x) => (
                <li key={x.playerId} className="row between">
                  <span>{x.name}</span>
                  <RemoveExclusion code={code} playerId={x.playerId} name={x.name} />
                </li>
              ))}
            </ul>
          )}
          <PlayerSearch code={code} stat={open?.statType ?? session.stat_type} mode="exclude" />
        </section>
      )}

      {!view.me.isHost && view.exclusions.length > 0 && (
        <section className="card">
          <h2>Excluded cricketers</h2>
          <ul className="list">
            {view.exclusions.map((x) => <li key={x.playerId}>{x.name}</li>)}
          </ul>
        </section>
      )}

      <Leaderboard rows={view.leaderboard} />

      {[...view.rounds].reverse().filter((r) => r.status === "revealed").map((r) => (
        <section className="card" key={r.id}>
          <h2>Round {r.number} results: {STAT_LABEL[r.statType]}</h2>
          <Results round={r} />
        </section>
      ))}
    </>
  );
}

function PicksList({ round }: { round: RoundView }) {
  if (round.entries.length === 0) return <p className="muted">Nobody has picked yet.</p>;
  return (
    <ul className="list">
      {round.entries.map((e) => (
        <li key={e.selectionId} className="row between">
          <span>{e.participantName}: <strong>{e.playerName}</strong></span>
          <span className="pill">{e.hasGuess ? "guessed" : "no guess yet"}</span>
        </li>
      ))}
    </ul>
  );
}

function Leaderboard({ rows }: { rows: { participantId: string; name: string; points: number; rounds: number; exact: number; wins: number }[] }) {
  return (
    <section className="card">
      <h2>Leaderboard</h2>
      <table>
        <thead>
          <tr><th>#</th><th>Player</th><th className="num">Pts</th><th className="num">Rounds</th><th className="num">Exact</th><th className="num">Wins</th></tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.participantId}>
              <td>{i + 1}</td><td>{r.name}</td>
              <td className="num"><strong>{r.points}</strong></td>
              <td className="num">{r.rounds}</td><td className="num">{r.exact}</td><td className="num">{r.wins}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Results({ round }: { round: RoundView }) {
  return (
    <ul className="list">
      {round.entries.map((e: EntryView) => (
        <li key={e.selectionId}>
          <div className="row between">
            <span>
              {e.placement === 1 && <span className="win">{e.exact ? "Exact! " : "Closest: "}</span>}
              {e.participantName}: {e.playerName}
            </span>
            <strong>+{e.points ?? 0}</strong>
          </div>
          <div className="muted">
            Guess {e.guess === null ? "none" : formatNumber(e.guess)}
            {e.actual !== undefined && <> · Actual {formatNumber(e.actual)}</>}
            {e.absDifference !== undefined && <> · Off by {formatNumber(e.absDifference)}</>}
          </div>
          {e.breakdown && (
            <div className="muted">
              Test {formatNumber(e.breakdown.test)} · ODI {formatNumber(e.breakdown.odi)} · T20I {formatNumber(e.breakdown.t20i)}
              {" "}· {e.isManual ? "Manual entry" : e.source}, as of {e.cutoffDate}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
