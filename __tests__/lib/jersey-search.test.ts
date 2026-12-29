import { describe, it, expect } from "vitest";
import fixture from "@/contracts/fixtures/jersey-search-cases.json";
import {
  clubLookupTerms,
  jerseySearchWhere,
  matchesJerseySearch,
  MAX_SEARCH_LENGTH,
  MAX_SEARCH_TOKENS,
  parseJerseySearch,
} from "@/lib/jersey-search";

describe("parseJerseySearch", () => {
  it("retire les mots vides et les mots d'une lettre", () => {
    const { tokens } = parseJerseySearch("Maillot de Lyon a 2008");
    expect(tokens.map((t) => t.raw)).toEqual(["lyon", "2008"]);
  });

  it("garde au plus 5 mots", () => {
    const { tokens } = parseJerseySearch("aa bb cc dd ee ff gg");
    expect(tokens).toHaveLength(MAX_SEARCH_TOKENS);
  });

  it("tronque le texte à 80 caractères", () => {
    const { text } = parseJerseySearch("x".repeat(200));
    expect(text).toHaveLength(MAX_SEARCH_LENGTH);
  });

  it("ne garde qu'une fois un mot répété", () => {
    expect(parseJerseySearch("lyon Lyon LYON").tokens).toHaveLength(1);
  });

  it("reconnaît un type sans accents, en français et en anglais", () => {
    expect(parseJerseySearch("exterieur").tokens[0].types).toEqual(["AWAY"]);
    expect(parseJerseySearch("Extérieur").tokens[0].types).toEqual(["AWAY"]);
    expect(parseJerseySearch("away").tokens[0].types).toEqual(["AWAY"]);
    expect(parseJerseySearch("gardien").tokens[0].types).toEqual(["GOALKEEPER"]);
  });

  it("reconnaît un type tapé à moitié, à partir de 3 lettres", () => {
    expect(parseJerseySearch("exteri").tokens[0].types).toEqual(["AWAY"]);
    expect(parseJerseySearch("ex").tokens[0].types).toEqual([]);
  });

  it("ne voit aucun type dans un nom de club", () => {
    expect(parseJerseySearch("lyon").tokens[0].types).toEqual([]);
  });
});

describe("matchesJerseySearch (cas partagés web et iOS)", () => {
  for (const c of fixture.cases) {
    it(`« ${c.query} » ${c.match ? "trouve" : "ne trouve pas"} ${c.item.name}`, () => {
      expect(matchesJerseySearch(c.item, parseJerseySearch(c.query))).toBe(c.match);
    });
  }
});

describe("jerseySearchWhere", () => {
  it("un mot : un OU sur le nom, le club et le type reconnu", () => {
    const parsed = parseJerseySearch("domicile");
    expect(jerseySearchWhere(parsed, [["club-1"]])).toEqual({
      AND: [
        {
          OR: [
            { name: { contains: "domicile", mode: "insensitive" } },
            { clubId: { in: ["club-1"] } },
            { type: { in: ["HOME"] } },
          ],
        },
      ],
    });
  });

  it("une saison n'est cherchée que pour un mot qui a un chiffre, « / » lu comme « - »", () => {
    const parsed = parseJerseySearch("2008/09");
    expect(jerseySearchWhere(parsed, [[]])).toEqual({
      AND: [
        {
          OR: [
            { name: { contains: "2008/09", mode: "insensitive" } },
            { season: { contains: "2008-09" } },
          ],
        },
      ],
    });
  });

  it("deux mots : un ET de deux OU", () => {
    const where = jerseySearchWhere(parseJerseySearch("lyon 2008"), [["lyon"], []]);
    expect(where.AND).toHaveLength(2);
  });

  it("tous les mots ignorés : la règle d'avant, texte entier dans le nom ou le club", () => {
    const parsed = parseJerseySearch("le");
    expect(clubLookupTerms(parsed)).toEqual(["le"]);
    expect(jerseySearchWhere(parsed, [["club-1"]])).toEqual({
      OR: [{ name: { contains: "le", mode: "insensitive" } }, { clubId: { in: ["club-1"] } }],
    });
  });

  it("texte vide : aucun filtre", () => {
    const parsed = parseJerseySearch("   ");
    expect(clubLookupTerms(parsed)).toEqual([]);
    expect(jerseySearchWhere(parsed, [])).toEqual({});
  });

  it("demande les clubs une fois par mot gardé, dans l'ordre", () => {
    expect(clubLookupTerms(parseJerseySearch("maillot lyon 2008"))).toEqual(["lyon", "2008"]);
  });
});
