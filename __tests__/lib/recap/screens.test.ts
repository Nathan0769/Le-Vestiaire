import { describe, it, expect } from "vitest";
import { buildScreens, type RecapFacts } from "@/lib/recap/screens";
import { recapScreenSchema } from "@/lib/recap/schema";
import { makeJersey } from "@/__tests__/helpers/recap-factories";

const gems = (n: number) => Array.from({ length: n }, (_, i) => makeJersey({ jerseyId: `gem-${i}` }));

/** Toutes les données sont là : seules les règles d'affichage enlèvent des écrans. */
function facts(overrides: Partial<RecapFacts> = {}): RecapFacts {
  const jersey = makeJersey();
  return {
    kind: "SEASON",
    total: 24,
    added: 24,
    introJersey: jersey,
    countJerseys: [jersey],
    beatsPercent: 89,
    club: {
      clubId: "lyon", name: "Olympique Lyonnais", color: "#1B458F", count: 14, sharePercent: 58,
      firstYear: 1999, lastYear: 2026, jerseys: [jersey],
    },
    era: { years: 27, oldest: { year: 1999, jersey }, newest: { year: 2026, jersey } },
    gems: gems(3),
    quizSeed: "membre",
    value: { total: 1860.5, valuedCount: 22 },
    profile: { key: "printer", oneIn: 11, jerseys: [jersey] },
    player: { name: "LACAZETTE", number: 10, count: 4 },
    wish: makeJersey({ jerseyId: "envie" }),
    month: { month: 11, count: 6 },
    tour: { clubs: 10, leagues: 5 },
    singleAddedMonth: 11,
    ...overrides,
  };
}

const types = (f: RecapFacts) => buildScreens(f).map((s) => s.type);
const get = <T extends string>(f: RecapFacts, type: T) =>
  buildScreens(f).find((s) => s.type === type) as Extract<ReturnType<typeof buildScreens>[number], { type: T }>;

describe("écrans selon la taille de la collection", () => {
  it.each(["SEASON", "LOCKER"] as const)("aucun écran sans maillot (%s)", (kind) => {
    expect(types(facts({ kind, total: 0, added: 0 }))).toEqual([]);
  });

  it.each(["SEASON", "LOCKER"] as const)("1 maillot (%s)", (kind) => {
    expect(types(facts({ kind, total: 1, added: 1, gems: gems(1), player: null }))).toEqual([
      "intro", "count", "value", "wish", "final",
    ]);
  });

  it.each(["SEASON", "LOCKER"] as const)("2 maillots (%s)", (kind) => {
    expect(types(facts({ kind, total: 2, added: 2, gems: gems(2) }))).toEqual([
      "intro", "count", "era", "gem", "value", "player", "wish", "final",
    ]);
  });

  it.each(["SEASON", "LOCKER"] as const)("3 maillots : tous les écrans, dans l'ordre (%s)", (kind) => {
    expect(types(facts({ kind, total: 3, added: 3 }))).toEqual([
      "intro", "count", "club", "era", "gem", "value", "profile", "player", "wish", "final",
    ]);
  });

  it("garde un récap riche avec 1 seul ajout et 40 maillots", () => {
    expect(types(facts({ total: 40, added: 1 }))).toContain("profile");
  });

  it("ne garde que l'essentiel sans donnée", () => {
    const empty = facts({ club: null, era: null, gems: [], value: null, profile: null, player: null, wish: null });
    expect(types(empty)).toEqual(["intro", "count", "final"]);
  });

  it("respecte le contrat", () => {
    for (const screen of buildScreens(facts())) {
      expect(recapScreenSchema.safeParse(screen).error).toBeUndefined();
    }
  });
});

describe("conditions des écrans", () => {
  it("cache un club présent une seule fois", () => {
    expect(types(facts({ club: { ...facts().club!, count: 1 } }))).not.toContain("club");
  });

  it("cache un écart de 1 an", () => {
    expect(types(facts({ era: { ...facts().era!, years: 1 } }))).not.toContain("era");
  });

  it("cache la pépite avec 1 seul maillot éligible", () => {
    expect(types(facts({ gems: gems(1) }))).not.toContain("gem");
  });

  it("donne la pépite sans devinette avec 2 maillots éligibles", () => {
    expect(get(facts({ gems: gems(2) }), "gem").choices).toBeNull();
  });

  it("propose une devinette de 3 maillots, bonne réponse comprise", () => {
    const gem = get(facts(), "gem");
    expect(gem.choices?.map((c) => c.jerseyId).sort()).toEqual(["gem-0", "gem-1", "gem-2"]);
  });

  it("garde le même ordre de choix pour un même membre", () => {
    expect(get(facts(), "gem").choices).toEqual(get(facts(), "gem").choices);
  });

  it("ne place pas toujours la bonne réponse au même endroit", () => {
    const positions = Array.from({ length: 30 }, (_, i) =>
      get(facts({ quizSeed: `membre-${i}` }), "gem").choices!.findIndex((c) => c.jerseyId === "gem-0")
    );
    expect(new Set(positions).size).toBe(3);
  });

  it("cache une valeur sans maillot estimé", () => {
    expect(types(facts({ value: { total: 0, valuedCount: 0 } }))).not.toContain("value");
  });
});

describe("nombre et comparaison", () => {
  it("compte les ajouts dans « Ta saison 2026 »", () => {
    expect(get(facts({ total: 40, added: 5 }), "count").count).toBe(5);
  });

  it("compte toute la collection dans « Ton vestiaire »", () => {
    expect(get(facts({ kind: "LOCKER", total: 40, added: 0 }), "count").count).toBe(40);
  });

  it("compare à partir de 3 ajouts", () => {
    expect(get(facts({ added: 3 }), "count").beatsPercent).toBe(89);
  });

  it("ne compare pas à 2 ajouts", () => {
    expect(get(facts({ added: 2 }), "count").beatsPercent).toBeNull();
  });

  it("ne compare jamais « Ton vestiaire »", () => {
    const f = facts({ kind: "LOCKER" });
    expect([get(f, "count").beatsPercent, get(f, "final").beatsPercent]).toEqual([null, null]);
  });
});

describe("carte finale", () => {
  it("reprend toutes les infos", () => {
    expect(get(facts(), "final")).toMatchObject({
      count: 24,
      beatsPercent: 89,
      club: { name: "Olympique Lyonnais", count: 14, sharePercent: 58 },
      profile: { key: "printer", oneIn: 11 },
      player: { name: "LACAZETTE", number: 10, count: 4 },
      era: { years: 27, firstYear: 1999, lastYear: 2026 },
      month: { month: 11, count: 6 },
      tour: { clubs: 10, leagues: 5 },
      single: null,
      value: 1860.5,
    });
  });

  it("ne montre jamais l'envie", () => {
    expect(JSON.stringify(get(facts(), "final"))).not.toContain("envie");
  });

  it("retire les infos dont l'écran est absent", () => {
    const final = get(facts({ total: 2, added: 2 }), "final");
    expect([final.club, final.profile, final.tour, final.month]).toEqual([null, null, null, null]);
  });

  it("n'a pas de mois record dans « Ton vestiaire »", () => {
    expect(get(facts({ kind: "LOCKER" }), "final").month).toBeNull();
  });

  it("montre le maillot seul et son mois d'ajout", () => {
    const f = facts({ total: 1, added: 1, gems: gems(1) });
    expect(get(f, "final")).toMatchObject({ gems: [], single: { jersey: f.introJersey, addedMonth: 11 } });
  });

  it("cache le mois d'ajout du maillot seul dans « Ton vestiaire »", () => {
    expect(get(facts({ kind: "LOCKER", total: 1, added: 0 }), "final").single?.addedMonth).toBeNull();
  });

  it("montre une seule pépite quand il n'y en a qu'une", () => {
    expect(get(facts({ gems: gems(1) }), "final").gems).toHaveLength(1);
  });
});
