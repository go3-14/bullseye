/** Serves a small player list at the test PLAYERS_URL, so no test reaches the network. */
const PLAYERS_URL = "https://players.test/players.json";
export const DOWN_URL = "https://down.test/players.json";
const realFetch = globalThis.fetch.bind(globalThis);

export const testPlayers = {
  cutoff: "2026-12-01",
  listsFetched: "2026-12-01",
  teams: ["", "India"],
  players: [
    ["Sachin Tendulkar", [15921, 0, 0], [0, 201, 0], "cc", null, "2026-01", "Sachin Ramesh Tendulkar", 1, 2013],
    ["Rahul Dravid", [13288, 0, 0], null, "cc", null, "2026-01", null, 1, 2012],
    ["Anil Kumble", [2956, 0, 0], [0, 619, 0], "cc", null, "2026-01", null, 1, 2008],
    ["Virat Kohli", [12000, 0, 0], null, "cc", null, "2026-01", null, 1, 2025],
    ["Kapil Dev", [5248, 0, 0], [0, 434, 0], "cc", null, "2026-01", null, 1, 1994],
    ["Ravi Ashwin", [3000, 0, 0], [0, 400, 0], "cc", null, "2026-01", null, 1, 2024],
    ["Jasprit Bumrah", [0, 0, 0], [0, 200, 0], "cc", null, "2026-01", null, 1, 2025],
    ["Rohit Sharma", [17000, 0, 0], null, "cc", null, "2026-01", null, 1, 2025],
    ["Shikhar Dhawan", [6793, 0, 0], null, "cc", null, "2026-01", null, 1, 2022],
    ["Debut Only", null, null, "cc", null, "2026-01", null, 1, 2026],
  ],
};

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === DOWN_URL) return new Response("nope", { status: 500 });
  if (url === PLAYERS_URL) return new Response(JSON.stringify(testPlayers), { headers: { "Content-Type": "application/json" } });
  return realFetch(input, init);
}) as typeof fetch;
