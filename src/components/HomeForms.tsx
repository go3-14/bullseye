"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSession, joinSession } from "@/app/actions";
import { useRunAction } from "./useRunAction";

export function CreateSessionForm() {
  const router = useRouter();
  const { run, error, pending } = useRunAction();
  const [sessionName, setSessionName] = useState("");
  const [hostName, setHostName] = useState("");
  const [statType, setStatType] = useState("runs");

  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => createSession({ sessionName, hostName, statType }),
          (r) => router.push(`/s/${r.code}`),
        );
      }}
    >
      <h2>Start a new game</h2>
      <div>
        <label htmlFor="sname">Session name</label>
        <input id="sname" value={sessionName} onChange={(e) => setSessionName(e.target.value)} placeholder="Saturday Cricket Night" maxLength={60} required />
      </div>
      <div>
        <label htmlFor="hname">Your name</label>
        <input id="hname" value={hostName} onChange={(e) => setHostName(e.target.value)} maxLength={30} required />
      </div>
      <div>
        <label htmlFor="stat">First round statistic</label>
        <select id="stat" value={statType} onChange={(e) => setStatType(e.target.value)}>
          <option value="runs">International runs</option>
          <option value="wickets">International wickets</option>
        </select>
      </div>
      <button type="submit" disabled={pending}>{pending ? "Creating..." : "Create session"}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

export function JoinSessionForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const { run, error, pending } = useRunAction();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");

  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => joinSession({ code, name }),
          (r) => router.push(`/s/${r.code}`),
        );
      }}
    >
      <h2>Join a game</h2>
      <div>
        <label htmlFor="jcode">Session code</label>
        <input id="jcode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} autoCapitalize="characters" autoComplete="off" required />
      </div>
      <div>
        <label htmlFor="jname">Your name</label>
        <input id="jname" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} required />
      </div>
      <button type="submit" disabled={pending}>{pending ? "Joining..." : "Join session"}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
