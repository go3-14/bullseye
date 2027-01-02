import { describe, expect, it } from "vitest";
import { figureFor, findCricketer, PlayersUnavailable, warmPlayers } from "../src/players";
import { DOWN_URL } from "./setup";

const URL_ = "https://players.test/players.json";

describe("player figures", () => {
  it("finds a cricketer by name, ignoring case and spacing", async () => {
    const c = await findCricketer(URL_, "  sachin   TENDULKAR ");
    expect(c?.name).toBe("Sachin Tendulkar");
  });

  it("returns null for an unknown name", async () => {
    expect(await findCricketer(URL_, "Nobody Known")).toBeNull();
  });

  it("scores runs and wickets with the sum of the three parts", async () => {
    const c = await findCricketer(URL_, "Sachin Tendulkar");
    expect(figureFor(c, "runs")).toEqual({ name: "Sachin Tendulkar", total: 15921, parts: [15921, 0, 0], src: "c", asof: "2026-01" });
    expect(figureFor(c, "wickets")?.total).toBe(201);
  });

  it("gives no figure when the cricketer has none for the statistic", async () => {
    const c = await findCricketer(URL_, "Debut Only");
    expect(figureFor(c, "runs")).toBeNull();
    expect(figureFor(c, "wickets")).toBeNull();
    expect(figureFor(null, "runs")).toBeNull();
  });

  it("counts a batter with no wickets as zero wickets", async () => {
    const c = await findCricketer(URL_, "Rahul Dravid");
    expect(figureFor(c, "wickets")?.total).toBe(0);
  });

  it("reports the list as unavailable when it cannot be fetched", async () => {
    await expect(findCricketer(DOWN_URL, "Sachin Tendulkar")).rejects.toBeInstanceOf(PlayersUnavailable);
  });

  it("can be warmed ahead of a start", async () => {
    await expect(warmPlayers(URL_)).resolves.toBeUndefined();
  });
});
