import { describe, expect, it } from "vitest";
import type { PlayerView } from "@cricket/shared";
import { playerMark, startProblem, timerLabel } from "./lobby";

const player = (id: string, status: PlayerView["status"]): PlayerView => ({ id, name: id, status, wins: 0 });

describe("startProblem", () => {
  it("needs two connected players", () => {
    expect(startProblem([player("a", "on")])).not.toBeNull();
    expect(startProblem([player("a", "on"), player("b", "dropped")])).not.toBeNull();
    expect(startProblem([player("a", "on"), player("b", "away"), player("c", "on")])).toBeNull();
  });
});

describe("labels", () => {
  it("names each timer choice", () => {
    expect(timerLabel(60)).toBe("1 minute");
    expect(timerLabel(90)).toBe("90 seconds");
    expect(timerLabel(120)).toBe("2 minutes");
    expect(timerLabel(null)).toBe("No limit");
  });

  it("marks the host, and players who dropped or left", () => {
    expect(playerMark(player("a", "on"), "a")).toBe("Host");
    expect(playerMark(player("b", "dropped"), "a")).toBe("Dropped");
    expect(playerMark(player("b", "away"), "a")).toBe("Left");
    expect(playerMark(player("b", "on"), "a")).toBeNull();
  });
});
