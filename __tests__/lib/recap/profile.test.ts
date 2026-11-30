import { describe, it, expect } from "vitest";
import { PROFILE_RARITY } from "@/lib/recap/config";
import { assignProfile, matchedProfiles } from "@/lib/recap/profile";
import { PROFILE_KEYS } from "@/lib/recap/schema";
import type { RecapItem } from "@/lib/recap/types";
import { makeItem, makeNeutral } from "@/__tests__/helpers/recap-factories";

let club = 0;
/** `n` exemplaires de clubs différents, pour ne pas remplir « Fidèle ». */
const many = (n: number, overrides: Parameters<typeof makeItem>[0] = {}): RecapItem[] =>
  Array.from({ length: n }, () => makeItem({ clubId: `c${++club}`, ...overrides }));
const has = (items: RecapItem[], key: string) => matchedProfiles(items).includes(key as never);

describe("ordre de rareté", () => {
  it("contient chaque profil une fois, sauf le repli", () => {
    expect([...PROFILE_RARITY].sort()).toEqual(PROFILE_KEYS.filter((k) => k !== "allrounder").sort());
  });
});

// [profil, exemplaires qui comptent, pile sur le seuil (qui comptent, neutres), juste sous le seuil]
const PERCENT_RULES: [string, Parameters<typeof makeItem>[0], [number, number], [number, number]][] = [
  ["keeper", { jersey: { type: "GOALKEEPER" } }, [3, 17], [3, 18]],
  ["special", { jersey: { type: "HALLOWEEN" } }, [2, 6], [2, 7]],
  ["daredevil", { isFromMysteryBox: true }, [2, 6], [2, 7]],
  ["pro", { version: "AUTHENTIC" }, [3, 7], [3, 8]],
  ["national", { leagueId: "uefa" }, [3, 7], [3, 8]],
  ["third", { jersey: { type: "THIRD" } }, [3, 7], [3, 8]],
  ["gifted", { isGift: true }, [3, 7], [3, 8]],
  ["newcomer", { jersey: { season: "2025-26" } }, [3, 2], [5, 4]],
  ["nostalgic", { jersey: { season: "2014-15" } }, [3, 7], [3, 8]],
  ["away", { jersey: { type: "AWAY" } }, [3, 3], [3, 4]],
  ["printer", { playerNumber: 0 }, [2, 2], [2, 3]],
  ["loyal", { clubId: "lyon" }, [3, 2], [4, 3]],
];

describe("seuils en part de la collection", () => {
  it.each(PERCENT_RULES)("%s : pile sur le seuil", (key, overrides, [matching, others]) => {
    expect(has([...many(matching, overrides), ...makeNeutral(others)], key)).toBe(true);
  });

  it.each(PERCENT_RULES)("%s : juste sous le seuil", (key, overrides, _at, [matching, others]) => {
    expect(has([...many(matching, overrides), ...makeNeutral(others)], key)).toBe(false);
  });
});

describe("nombre minimum", () => {
  it.each([
    ["keeper", { jersey: { type: "GOALKEEPER" } }, 1],
    ["special", { jersey: { type: "SPECIAL" } }, 1],
    ["daredevil", { isFromMysteryBox: true }, 1],
    ["autograph", { isSigned: true }, 1],
    ["pro", { version: "PLAYER_ISSUE" }, 1],
    ["national", { leagueId: "caf" }, 1],
    ["third", { jersey: { type: "THIRD" } }, 1],
    ["gifted", { isGift: true }, 1],
    ["away", { jersey: { type: "AWAY" } }, 2],
  ] as [string, Parameters<typeof makeItem>[0], number][])(
    "%s : refusé avec un maillot de moins, même si la part suffit",
    (key, overrides, n) => {
      expect(has([...many(n, overrides), ...makeNeutral(3 - n)], key)).toBe(false);
    }
  );

  it("autograph : 2 maillots signés suffisent, quelle que soit la part", () => {
    expect(has([...many(2, { isSigned: true }), ...makeNeutral(30)], "autograph")).toBe(true);
  });

  it.each([
    [49, false],
    [50, true],
  ])("curator : %i maillots donne %s", (n, expected) => {
    expect(has(makeNeutral(n), "curator")).toBe(expected);
  });

  it.each([
    [3, false],
    [4, true],
  ])("globetrotter : %i championnats donne %s", (n, expected) => {
    const items = Array.from({ length: n }, (_, i) => makeItem({ clubId: `g${i}`, leagueId: `league-${i}` }));
    expect(has(items, "globetrotter")).toBe(expected);
  });
});

describe("maillots comptés", () => {
  it("compte ensemble third et fourth", () => {
    const items = [...many(1, { jersey: { type: "THIRD" } }), ...many(1, { jersey: { type: "FOURTH" } }), ...makeNeutral(1)];
    expect(has(items, "third")).toBe(true);
  });

  it.each(["AUTHENTIC", "STOCK_PRO", "PLAYER_ISSUE", "MATCH_WORN"])("pro : compte %s", (version) => {
    expect(has([...many(2, { version }), ...makeNeutral(1)], "pro")).toBe(true);
  });

  it.each(["REPLICA", "REISSUE"])("pro : ne compte pas %s", (version) => {
    expect(has(many(3, { version }), "pro")).toBe(false);
  });

  it.each(["uefa", "caf", "concacaf", "conmebol", "afc", "ofc"])("national : compte la ligue %s", (leagueId) => {
    expect(has([...many(2, { leagueId }), ...makeNeutral(1)], "national")).toBe(true);
  });

  it("national : ne compte pas un club", () => {
    expect(has(many(3, { leagueId: "ligue-1" }), "national")).toBe(false);
  });

  it.each(["HOME", "AWAY", "THIRD", "FOURTH", "GOALKEEPER"])("special : ne compte pas %s", (type) => {
    expect(has(many(3, { jersey: { type } }), "special")).toBe(false);
  });

  it("printer : un nom vide ne compte pas", () => {
    expect(has(many(3, { playerName: "  " }), "printer")).toBe(false);
  });

  it("newcomer : une saison illisible ne compte pas dans la part", () => {
    const items = [...many(3, { jersey: { season: "2026-27" } }), ...many(5, { jersey: { season: "?" } })];
    expect(has(items, "newcomer")).toBe(true);
  });

  it("newcomer : aucune saison lisible ne donne pas le profil", () => {
    expect(has(many(3, { jersey: { season: "?" } }), "newcomer")).toBe(false);
  });
});

describe("assignProfile", () => {
  it("ne donne aucun profil à 2 maillots", () => {
    expect(assignProfile(many(2, { isSigned: true }))).toBeNull();
  });

  it("choisit le profil le plus rare parmi ceux remplis", () => {
    // Remplit aussi Floqueur et Fidèle, plus courants
    const items = Array.from({ length: 3 }, () => makeItem({ playerName: "Test", isFromMysteryBox: true }));
    expect(assignProfile(items)?.key).toBe("daredevil");
  });

  it("donne le Polyvalent quand rien ne correspond", () => {
    expect(assignProfile(makeNeutral(3))?.key).toBe("allrounder");
  });

  it("montre les maillots qui valent le profil", () => {
    const signed = many(2, { isSigned: true });
    const result = assignProfile([...makeNeutral(5), ...signed]);
    expect(result?.jerseys.map((j) => j.jerseyId).sort()).toEqual(signed.map((i) => i.jersey.jerseyId).sort());
  });

  it("montre au plus 9 maillots, sans doublon", () => {
    const same = Array.from({ length: 3 }, () => makeItem({ jersey: { jerseyId: "double" } }));
    const result = assignProfile([...same, ...Array.from({ length: 20 }, () => makeItem())]);
    const ids = result!.jerseys.map((j) => j.jerseyId);
    expect([ids.length, new Set(ids).size]).toEqual([9, 9]);
  });
});
