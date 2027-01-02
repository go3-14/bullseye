import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BigCard, cardName, headlineSize } from "./BigCard";

describe("cardName", () => {
  it("makes a cricketer's surname the headline, and keeps a film's title whole", () => {
    expect(cardName("AB de Villiers", "cricket")).toEqual(["AB", "de Villiers"]);
    expect(cardName("Pelé", "cricket")).toEqual(["", "Pelé"]);
    expect(cardName("The Dark Knight", "movies")).toEqual(["", "The Dark Knight"]);
  });
});

describe("headlineSize", () => {
  const cqw = (s: string) => Number(headlineSize(s).match(/[\d.]+/)![0]);
  it("shrinks for long words and long titles, but never to nothing", () => {
    expect(cqw("Root")).toBe(32);
    expect(cqw("Muralitharan")).toBeLessThan(cqw("Stokes"));
    expect(cqw("The Lord of the Rings: The Fellowship of the Ring")).toBeLessThan(cqw("The Dark Knight"));
    expect(cqw("x".repeat(200))).toBe(7);
  });
});

describe("BigCard", () => {
  it("keeps the number off the page until the card is up", () => {
    const card = (up: boolean) => renderToStaticMarkup(<BigCard name="Joe Root" kind="cricket" value="23,439" unit="runs" up={up} />);
    expect(card(false)).not.toContain("23,439");
    expect(card(true)).toContain("23,439");
  });

  it("drops a film's year from the headline when the note shows it", () => {
    expect(renderToStaticMarkup(<BigCard name="Heat (1995)" kind="movies" note="1995" />)).toContain(">Heat</b>");
    expect(renderToStaticMarkup(<BigCard name="Heat (1995)" kind="movies" />)).toContain(">Heat (1995)</b>");
  });

  it("is a labelled button only when it can be tapped", () => {
    expect(renderToStaticMarkup(<BigCard name="Joe Root" kind="cricket" />)).not.toContain("<button");
    expect(renderToStaticMarkup(<BigCard name="Joe Root" kind="cricket" onTap={() => {}} />)).toContain('aria-label="Turn over Joe Root"');
  });
});
