import { describe, expect, it } from "vitest";
import { parseExtraPlayers, parsePeopleCsv, splitCsvLine } from "./people";

describe("splitCsvLine", () => {
  it("handles quoted commas and escaped quotes", () => {
    expect(splitCsvLine('a,"b,c","d ""e"""')).toEqual(["a", "b,c", 'd "e"']);
    expect(splitCsvLine("a,,c")).toEqual(["a", "", "c"]);
  });
});

describe("parsePeopleCsv", () => {
  const csv = [
    "identifier,name,unique_name,key_bcci,key_cricinfo,key_cricinfo_2",
    "6b71e6cf,KC Sangakkara,KC Sangakkara,,50710,",
    "aaaa1111,Someone,Someone,,,",
    "bbbb2222,Odd,Odd,,not-a-number,",
  ].join("\n");

  it("maps Cricsheet ids to Cricinfo ids", () => {
    const m = parsePeopleCsv(csv);
    expect(m.get("6b71e6cf")).toEqual({ id: "6b71e6cf", name: "KC Sangakkara", cricinfoId: "50710" });
  });
  it("leaves missing or non-numeric Cricinfo ids as null", () => {
    const m = parsePeopleCsv(csv);
    expect(m.get("aaaa1111")!.cricinfoId).toBeNull();
    expect(m.get("bbbb2222")!.cricinfoId).toBeNull();
  });
  it("rejects a file without the expected columns", () => {
    expect(() => parsePeopleCsv("a,b\n1,2")).toThrow();
  });
});

describe("parseExtraPlayers", () => {
  it("skips header, comments and blank lines", () => {
    const text = "cricinfo_id,name\n# a comment\n\n123,Some Player\n456,\"Last, First\"\nabc,Bad\n";
    expect(parseExtraPlayers(text)).toEqual([
      { cricinfoId: "123", name: "Some Player" },
      { cricinfoId: "456", name: "Last, First" },
    ]);
  });
});
