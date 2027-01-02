// Development only: renders the in-room screens with sample data. Not part of the production build.
// Query: ?screen=setup|picking|reveal|over|chat|scores|lobby (lobby: &players=1..8), &role=host|guest|spectator (default host),
// &case=normal|tie|nowinner|empty (reveal), &timer=none|soon (picking), &theme=light (default dark).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Scene } from "@/table/Scene";
import { armFlip } from "@/table/flip";
import type { ChatMsg, PickView, PlayerView, ResultView, RoomView, RoundView } from "@cricket/shared";
import "@fontsource-variable/big-shoulders-display";
import "@fontsource-variable/figtree";
import "../index.css";
import type { RoomLink, ScreenProps } from "./types";
import { Setup } from "./game/Setup";
import { Picking } from "./game/Picking";
import { Reveal } from "./game/Reveal";
import { Over } from "./game/Over";
import { Scores } from "./game/Scores";
import { Chat } from "./Chat";
import { Lobby } from "./Lobby";

const params = new URLSearchParams(window.location.search);
const role = params.get("role") ?? "host";
if (params.get("theme") !== "light") document.documentElement.classList.add("dark");

/** Eight players; the longest names are 20 characters, the limit the server allows. */
const NAMES = [
  "Theodora Ashbridge", "Bartholomew Jenkins", "Jacqueline Westbrook", "Xiaolong Fitzgerald",
  "Priyanka Venkatesan", "Maximilian Crowley", "Sebastian Oyelaran", "Montgomery Dobson",
];
const ids = NAMES.map((_, i) => `p${i + 1}`);
const HOST = ids[0]!;
const GUEST = ids[1]!;
const SPECTATOR = ids[7]!;
const YOU = role === "guest" ? GUEST : role === "spectator" ? SPECTATOR : HOST;

const players: PlayerView[] = NAMES.map((name, i) => ({
  id: ids[i]!,
  name,
  status: i === 5 ? "dropped" : i === 6 ? "away" : "on",
  wins: [2, 1, 0, 1, 0, 0, 0, 0][i] ?? 0,
}));

const pick = (name: string, total?: number): PickView =>
  total === undefined ? { name } : { name, total, parts: [total, 0, 0], src: "c", asof: "2026-12" };

const pickingRound = (): RoundView => ({
  no: 2,
  stat: "runs",
  target: 42_000,
  deadline: params.get("timer") === "none" ? null : Date.now() + (params.get("timer") === "soon" ? 8_000 : 75_000),
  order: ids.slice(0, 7),
  picks: {
    [ids[0]!]: [pick("Virat Kohli"), pick("Brian Lara")],
    [ids[1]!]: [pick("Sachin Tendulkar")],
    [ids[2]!]: [],
    [ids[3]!]: [pick("Ricky Ponting"), pick("Jacques Kallis"), pick("Shane Warne")],
    [ids[4]!]: [pick("Kumar Sangakkara")],
    [ids[5]!]: [],
    [ids[6]!]: [pick("Sanath Jayasuriya")],
  },
});

const revealRound = (kase: string): RoundView => {
  const round: RoundView = {
    no: 2,
    stat: "runs",
    target: 42_000,
    deadline: null,
    order: ids.slice(0, 5),
    picks: {
      [ids[0]!]: [pick("Virat Kohli", 27_000), pick("Brian Lara", 15_000)],
      [ids[1]!]: [pick("Sachin Tendulkar", 34_357), pick("Ricky Ponting", 13_000)],
      [ids[2]!]: [],
      [ids[3]!]: [pick("Jacques Kallis", 25_534)],
      [ids[4]!]: [pick("Kumar Sangakkara", 28_016), pick("Shane Warne", 3_154)],
    },
  };
  const results: ResultView[] = kase === "tie"
    ? [
        { pid: ids[0]!, total: 42_200, diff: 200, win: true },
        { pid: ids[4]!, total: 41_800, diff: -200, win: true },
        { pid: ids[1]!, total: 47_357, diff: 5_357, win: false },
        { pid: ids[3]!, total: 25_534, diff: -16_466, win: false },
        { pid: ids[2]!, total: 0, diff: -42_000, win: false },
      ]
    : kase === "nowinner"
      ? [
          { pid: ids[3]!, total: 25_534, diff: -16_466, win: false },
          { pid: ids[0]!, total: 42_000 - 20_000, diff: -20_000, win: false },
          { pid: ids[1]!, total: 52_357, diff: 10_357, win: false },
          { pid: ids[4]!, total: 31_170, diff: -10_830, win: false },
          { pid: ids[2]!, total: 0, diff: -42_000, win: false },
        ]
      : [
          { pid: ids[1]!, total: 42_357, diff: 357, win: true },
          { pid: ids[4]!, total: 41_170, diff: -830, win: false },
          { pid: ids[0]!, total: 42_000 + 1_500, diff: 1_500, win: false },
          { pid: ids[3]!, total: 25_534, diff: -16_466, win: false },
          { pid: ids[2]!, total: 0, diff: -42_000, win: false },
        ];
  if (kase === "empty") round.picks[ids[0]!] = [];
  return { ...round, results };
};

const room = (over: Partial<RoomView>): RoomView => ({
  code: "KXQ7M",
  gameId: "preview-game",
  you: YOU,
  host: HOST,
  phase: "picking",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players,
  round: null,
  used: { runs: ["Muttiah Muralitharan"], wickets: ["Glenn McGrath"] },
  winners: [],
  ...over,
});

const screenName = params.get("screen") ?? "picking";
const kase = params.get("case") ?? "normal";

const rooms: Record<string, RoomView> = {
  setup: room({ phase: "setup", round: null }),
  picking: room({ phase: "picking", round: pickingRound() }),
  reveal: room({ phase: "reveal", round: revealRound(kase) }),
  over: room({ phase: "over", round: revealRound("normal"), winners: [ids[0]!, ids[1]!] }),
  scores: room({ phase: "picking", round: pickingRound() }),
  chat: room({ phase: "picking", round: pickingRound() }),
  lobby: room({ phase: "lobby", round: null, players: players.slice(0, Math.min(8, Number(params.get("players") ?? 8))) }),
};

const chat: ChatMsg[] = [
  { id: "c1", pid: ids[1]!, name: NAMES[1]!, text: "Bold pick that", masked: "Bold pick that", at: Date.now() - 90_000 },
  { id: "c2", pid: ids[0]!, name: NAMES[0]!, text: "Is that your best? Wait until you see mine, there is no way this goes the way you think it does tonight at all, honestly", masked: "Is that your best? Wait until you see mine, there is no way this goes the way you think it does tonight at all, honestly", at: Date.now() - 60_000 },
  { id: "c3", pid: ids[3]!, name: NAMES[3]!, text: "Superb shot", masked: "Superb s****", at: Date.now() - 30_000 },
];

/** A fixed link: sends are logged to window.__sent so a test can read them. */
const link: RoomLink = {
  status: "open",
  ended: null,
  room: rooms[screenName] ?? null,
  chat,
  clockOffset: 0,
  send: (msg) => {
    const w = window as unknown as { __sent?: unknown[] };
    (w.__sent ??= []).push(msg);
    console.info("send", msg);
    return true;
  },
  onError: () => () => {},
};

const props: ScreenProps = { link, room: rooms[screenName] ?? rooms.picking! };

function Preview() {
  switch (screenName) {
    case "setup": return <Setup {...props} />;
    case "picking": return <Picking {...props} />;
    case "reveal": return <Reveal {...props} />;
    case "over": return <Over {...props} />;
    case "scores": return <Scores room={props.room} />;
    case "chat": return <Chat {...props} />;
    case "lobby": return <Lobby {...props} />;
    default: return <p>Unknown screen: {screenName}</p>;
  }
}

document.documentElement.dataset.game = "cricket";
// &flip=1 plays the card flip, as if this phone had just been picking.
if (params.get("flip") && props.room.round) armFlip(`${props.room.gameId}:${props.room.round.no}`);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-4">
      <Scene kind="cricket" />
      <Preview />
    </main>
  </StrictMode>,
);
