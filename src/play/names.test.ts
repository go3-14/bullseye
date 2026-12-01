import { describe, expect, it } from "vitest";
import { cleanLabel, cleanWikiValue, infoboxParam, legalNameFromWikitext, pickNames } from "./names";

// Synthetic wikitext shaped like {{Infobox cricketer}}; not copied from real articles.
const article = `
Some intro text {{Use dmy dates}}
{{Infobox cricketer
| name = Test Player
| image = Test.jpg
| fullname = Testy {{nowrap|Middle Player}}<ref>{{cite web|title=x}}</ref>
| birth_date = {{birth date|1990|1|1}}
| batting = [[Right-handed]]
| columns = 2
}}
'''Test Player''' is a cricketer.`;

describe("infobox parsing", () => {
  it("finds a parameter even with nested templates and refs", () => {
    expect(infoboxParam(article, ["fullname"])).toContain("Testy");
    expect(legalNameFromWikitext(article)).toBe("Testy Middle Player");
  });
  it("accepts birth_name and full_name spellings", () => {
    expect(legalNameFromWikitext("{{Infobox cricketer\n| birth_name = Abc Def Ghi\n}}")).toBe("Abc Def Ghi");
    expect(legalNameFromWikitext("{{Infobox cricketer\n| full_name = [[Jkl|Jkl]] Mno\n}}")).toBe("Jkl Mno");
  });
  it("returns null when there is no infobox or no name field", () => {
    expect(legalNameFromWikitext("no box here")).toBeNull();
    expect(legalNameFromWikitext("{{Infobox cricketer\n| name = X Y\n}}")).toBeNull();
  });
});

describe("cleanWikiValue", () => {
  it("strips markup and keeps diacritics", () => {
    expect(cleanWikiValue("José &nbsp;'''Ñoño''' <br/>Pérez")).toBe("José Ñoño Pérez");
  });
  it("rejects values that are not name-like", () => {
    expect(cleanWikiValue("{{unknown}}")).toBeNull();
    expect(cleanWikiValue("born 1990")).toBeNull();
    expect(cleanWikiValue("")).toBeNull();
  });
});

describe("names", () => {
  it("cleans disambiguators from labels", () => {
    expect(cleanLabel("Steve Smith (cricketer)")).toBe("Steve Smith");
    expect(cleanLabel("Imran Khan (cricketer, born 1987)")).toBe("Imran Khan");
    expect(cleanLabel(null)).toBeNull();
  });
  it("prefers the common name and keeps a legal name only if it adds something", () => {
    expect(pickNames("V Kohli", "Virat Kohli", null)).toEqual({ name: "Virat Kohli", legal: null });
    expect(pickNames("MS Dhoni", "MS Dhoni", "Mahendra Singh Dhoni")).toEqual({ name: "MS Dhoni", legal: "Mahendra Singh Dhoni" });
    expect(pickNames("X Y", null, null)).toEqual({ name: "X Y", legal: null });
    expect(pickNames("A B", "Ab Cd", "ab cd")).toEqual({ name: "Ab Cd", legal: null });
  });
});
