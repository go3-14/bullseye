import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { OnlineApp } from "@/online/OnlineApp";
import { onlineAvailable } from "@/online/server";
import { lastRoom, rememberRoom, roomCodeFrom } from "@/online/code";
import { Home } from "@/screens/Home";
import { NewGame } from "@/screens/NewGame";
import { GameScreen } from "@/screens/Game";
import { useStore } from "@/game/useStore";
import { usePlayers } from "@/game/usePlayers";
import { kindOf } from "@/game/metrics";
import { newGame } from "@/game/rules";
import { Scene } from "@/table/Scene";
import type { GameKind } from "@/game/types";

/** An online visit: `code` is the room, or null while choosing a name to create or join one. */
type Online = { code: string | null; live: boolean };

export default function App() {
  const { st, saveOk, commit } = useStore();
  const players = usePlayers();
  const [creating, setCreating] = useState<GameKind | null>(null);
  const [online, setOnline] = useState<Online | null>(() => {
    const code = onlineAvailable ? roomCodeFrom(location.search) : null;
    // A refresh in the middle of a game goes straight back in.
    return code ? { code, live: code === lastRoom() } : null;
  });
  const arrived = useRef(false);
  const g = st.openId ? st.games.find((x) => x.id === st.openId) ?? null : null;

  // Opened from an invite link: the room goes on top of a home entry, so Back returns home.
  useEffect(() => {
    const code = online?.code;
    if (arrived.current || !code || online.live) return;
    arrived.current = true;
    history.replaceState(null, "", location.pathname);
    history.pushState(null, "", `?room=${code}`);
  }, [online]);

  // Back and forward move between the home entry and a room's entry.
  useEffect(() => {
    const onPop = () => {
      const code = onlineAvailable ? roomCodeFrom(location.search) : null;
      setOnline(code ? { code, live: false } : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const enterRoom = (code: string) => {
    if (roomCodeFrom(location.search) !== code) history.pushState(null, "", `?room=${code}`);
    rememberRoom(code);
    setOnline({ code, live: true });
  };

  const leaveRoom = () => {
    if (roomCodeFrom(location.search)) history.replaceState(null, "", location.pathname);
    rememberRoom(null);
    setOnline(null);
  };

  const kind = online ? "cricket" : creating ?? (g ? kindOf(g) : null);
  // The theme swaps its primary colour per game type (see index.css).
  // Layout effect, so the colour is set before the first paint (no pink flash on an invite link).
  useLayoutEffect(() => {
    if (kind) document.documentElement.dataset.game = kind;
    else delete document.documentElement.dataset.game;
    window.scrollTo(0, 0);
  }, [kind, creating]);

  let screen;
  if (online) {
    screen = <OnlineApp code={online.code} live={online.live} onJoin={enterRoom} onLeave={leaveRoom} />;
  } else if (creating) {
    screen = (
      <NewGame
        kind={creating}
        onCancel={() => setCreating(null)}
        onCreate={(name, names, n) => {
          commit((s) => { const ng = newGame(name, names, n, s.games.length, creating); s.games.unshift(ng); s.openId = ng.id; });
          setCreating(null);
        }}
      />
    );
  } else if (g) {
    // Keyed by game and round so per-round UI state (selected picker, search) resets between rounds.
    screen = <GameScreen key={`${g.id}:${g.rounds.length}`} g={g} players={players} commit={commit} onHome={() => commit((s) => { s.openId = null; })} />;
  } else {
    screen = (
      <Home
        games={st.games} saveOk={saveOk} onNew={setCreating}
        onOpen={(id) => commit((s) => { s.openId = id; })}
        onPlayOnline={() => setOnline({ code: null, live: false })}
        onDelete={(id) => commit((s) => { s.games = s.games.filter((x) => x.id !== id); if (s.openId === id) s.openId = null; })}
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-4">
      <Scene kind={kind ?? "table"} />
      {screen}
      <Toaster position="bottom-center" richColors={false} duration={3000} />
    </main>
  );
}
