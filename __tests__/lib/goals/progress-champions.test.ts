import { describe, it, expect } from "vitest";
import { computeChampionsSlots, type CollectionEntry, type CatalogAvailability } from "@/lib/goals/progress";

let n = 0;
function entry(p: Partial<CollectionEntry> & Pick<CollectionEntry, "clubId" | "season">): CollectionEntry {
  n += 1;
  return {
    userJerseyId: `uj${n}`,
    jerseyId: `j${n}`,
    type: "HOME",
    version: "REPLICA",
    addedAt: new Date(Date.UTC(2026, 0, n)),
    imageUrl: `https://img/${n}.jpg`,
    ...p,
  };
}

const ALL_IN_CATALOG: CatalogAvailability = {
  clubSeasons: new Map([
    ["lyon", new Set(["2001-02", "2002-03", "2010-11"])],
    ["juventus", new Set(["2001-02"])],
  ]),
};

const slot = (slots: ReturnType<typeof computeChampionsSlots>, key: string) => {
  const s = slots.find((x) => x.key === key);
  if (!s) throw new Error(`case absente : ${key}`);
  return s;
};

describe("objectif champions des 5 grands", () => {
  it("compte 129 cases, sans Serie A 2004-05", () => {
    const slots = computeChampionsSlots([], ALL_IN_CATALOG);
    expect(slots).toHaveLength(129);
    expect(slots.some((s) => s.key === "serie-a:2004-05")).toBe(false);
  });

  it("remplit la case avec un maillot du club, badge si saison du titre", () => {
    const titre = entry({ clubId: "lyon", season: "2001-02" });
    const slots = computeChampionsSlots([titre], ALL_IN_CATALOG);
    const s = slot(slots, "ligue-1:2001-02");
    expect(s.state).toBe("filled");
    expect(s.displayed?.userJerseyId).toBe(titre.userJerseyId);
    expect(s.badge).toBe(true);
  });

  it("remplit sans badge avec un maillot d'une autre saison du club", () => {
    const autre = entry({ clubId: "lyon", season: "2010-11" });
    const s = slot(computeChampionsSlots([autre], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s.state).toBe("filled");
    expect(s.badge).toBe(false);
  });

  it("remplit sans badge avec une réédition de la saison du titre", () => {
    const reedition = entry({ clubId: "lyon", season: "2001-02", version: "REISSUE" });
    const s = slot(computeChampionsSlots([reedition], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s.state).toBe("filled");
    expect(s.badge).toBe(false);
  });

  it("affiche la saison du titre, sinon un domicile, puis le plus récent ; compte les autres", () => {
    const ancienExterieur = entry({ clubId: "lyon", season: "2010-11", type: "AWAY" });
    const domicile = entry({ clubId: "lyon", season: "2002-03", type: "HOME" });
    const recentExterieur = entry({ clubId: "lyon", season: "2010-11", type: "AWAY" });
    const s1 = slot(computeChampionsSlots([ancienExterieur, domicile, recentExterieur], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s1.displayed?.userJerseyId).toBe(domicile.userJerseyId);
    expect(s1.others).toBe(2);

    const titreExterieur = entry({ clubId: "lyon", season: "2001-02", type: "AWAY" });
    const s2 = slot(computeChampionsSlots([domicile, titreExterieur], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s2.displayed?.userJerseyId).toBe(titreExterieur.userJerseyId);

    const s3 = slot(computeChampionsSlots([ancienExterieur, recentExterieur], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s3.displayed?.userJerseyId).toBe(recentExterieur.userJerseyId);
  });

  it("laisse vide une case dont le club a des maillots au catalogue", () => {
    const s = slot(computeChampionsSlots([], ALL_IN_CATALOG), "ligue-1:2001-02");
    expect(s.state).toBe("empty");
    expect(s.seasonInCatalog).toBe(true);
  });

  it("annonce « bientôt au catalogue » quand le club n'a aucun maillot", () => {
    const s = slot(computeChampionsSlots([], ALL_IN_CATALOG), "premier-league:2001-02");
    expect(s.state).toBe("comingSoon");
  });
});
