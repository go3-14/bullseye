import { expect, it } from "vitest";
import { letterboxdUrl } from "./links";

it("links to the film's page, or searches for the title", () => {
  expect(letterboxdUrl({ name: "Heat (1995)", total: 43, link: "https://letterboxd.com/film/heat-1995/" })).toBe("https://letterboxd.com/film/heat-1995/");
  expect(letterboxdUrl({ name: "Dune: Part Three (2026)", total: null, ref: "1" })).toBe("https://letterboxd.com/search/films/Dune%3A%20Part%20Three/");
});
