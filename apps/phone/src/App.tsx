import { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { Home } from "@/screens/Home";
import { NewGame } from "@/screens/NewGame";
import { GameScreen } from "@/screens/Game";
import { useStore } from "@/game/useStore";
import { usePlayers } from "@/game/usePlayers";
import { kindOf } from "@/game/metrics";
import { newGame } from "@/game/rules";
import type { GameKind } from "@/game/types";

export default function App() {
  const { st, saveOk, commit } = useStore();
  const players = usePlayers();
  const [creating, setCreating] = useState<GameKind | null>(null);
  const g = st.openId ? st.games.find((x) => x.id === st.openId) ?? null : null;

  const kind = creating ?? (g ? kindOf(g) : null);
  // The theme swaps its primary colour per game type (see index.css).
  useEffect(() => {
    if (kind) document.documentElement.dataset.game = kind;
    else delete document.documentElement.dataset.game;
    window.scrollTo(0, 0);
  }, [kind, creating]);

  let screen;
  if (creating) {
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
        onDelete={(id) => commit((s) => { s.games = s.games.filter((x) => x.id !== id); if (s.openId === id) s.openId = null; })}
      />
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-16">
      {screen}
      <Toaster position="bottom-center" richColors={false} duration={3000} />
    </main>
  );
}
