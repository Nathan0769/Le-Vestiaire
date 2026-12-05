import { describe, it, expect } from "vitest";
import {
  clubTour,
  distinctJerseys,
  eraSpan,
  introJersey,
  seasonStartYear,
  topClub,
  topMonth,
  topPlayer,
  topWish,
} from "@/lib/recap/highlights";
import { makeItem, makeJersey } from "@/__tests__/helpers/recap-factories";

const day = (d: string) => new Date(`${d}T12:00:00Z`);

const cut = (id: string) => makeJersey({ jerseyId: id, cutoutUrl: `https://static.example.com/${id}.webp` });
const plain = (id: string) => makeJersey({ jerseyId: id });

describe("distinctJerseys", () => {
  it("prend d'abord les maillots détourés, dans l'ordre reçu", () => {
    const items = [plain("a"), cut("b"), plain("c"), cut("d")].map((jersey) => makeItem({ jersey }));
    expect(distinctJerseys(items, 3).map((j) => j.jerseyId)).toEqual(["b", "d", "a"]);
  });
});

describe("introJersey", () => {
  it("prend la première pépite détourée", () => {
    expect(introJersey([plain("g1"), cut("g2")], [cut("n1")]).jerseyId).toBe("g2");
  });

  it("sinon le maillot détouré le plus récent", () => {
    expect(introJersey([plain("g1")], [plain("n1"), cut("n2")]).jerseyId).toBe("n2");
  });

  it("sinon la première pépite, puis le plus récent", () => {
    expect(introJersey([plain("g1")], [plain("n1")]).jerseyId).toBe("g1");
    expect(introJersey([], [plain("n1")]).jerseyId).toBe("n1");
  });
});

describe("seasonStartYear", () => {
  it.each([
    ["2025-26", 2025],
    ["2025-2026", 2025],
    ["2025/26", 2025],
    ["2026", 2026],
    ["rétro", null],
    ["", null],
    ["20261", null],
  ])("%j donne %j", (season, year) => {
    expect(seasonStartYear(season)).toBe(year);
  });
});

describe("topClub", () => {
  it("prend le club le plus présent, avec sa part et ses saisons", () => {
    const items = [
      makeItem({ jersey: { season: "1999-00" } }),
      makeItem({ jersey: { season: "2026-27" } }),
      makeItem({ clubId: "inter", jersey: { clubName: "Inter Milan" } }),
    ];
    expect(topClub(items, null)).toMatchObject({
      clubId: "lyon",
      count: 2,
      sharePercent: 67,
      firstYear: 1999,
      lastYear: 2026,
    });
  });

  it("ne montre que des maillots du club, même quand un autre club a les ajouts les plus récents", () => {
    const items = [
      makeItem({ clubId: "lyon", createdAt: day("2026-01-01") }),
      makeItem({ clubId: "lyon", createdAt: day("2026-02-01") }),
      makeItem({ clubId: "inter", createdAt: day("2026-11-01") }),
    ];
    const lyon = new Set(items.filter((i) => i.clubId === "lyon").map((i) => i.jersey.jerseyId));
    const club = topClub(items, null)!;
    expect(club.jerseys.length).toBe(2);
    expect(club.jerseys.every((j) => lyon.has(j.jerseyId))).toBe(true);
  });

  it("départage une égalité par le club favori", () => {
    const items = [
      makeItem({ clubId: "lyon", createdAt: day("2026-01-01") }),
      makeItem({ clubId: "inter", createdAt: day("2026-02-01") }),
    ];
    expect(topClub(items, "lyon")?.clubId).toBe("lyon");
  });

  it("sans club favori, départage par l'ajout le plus récent", () => {
    const items = [
      makeItem({ clubId: "inter", createdAt: day("2026-02-01") }),
      makeItem({ clubId: "lyon", createdAt: day("2026-01-01") }),
    ];
    expect(topClub(items, "naples")?.clubId).toBe("inter");
  });

  it("n'utilise pas la saison d'une réédition", () => {
    const items = [
      makeItem({ version: "REISSUE", jersey: { season: "1999-00" } }),
      makeItem({ jersey: { season: "2024-25" } }),
    ];
    expect(topClub(items, null)?.firstYear).toBe(2024);
  });

  it("remplace une couleur de club illisible par le bleu nuit", () => {
    expect(topClub([makeItem({ clubColor: "bleu" })], null)?.color).toBe("#0A1428");
  });

  it("donne null sans maillot", () => {
    expect(topClub([], null)).toBeNull();
  });
});

describe("eraSpan", () => {
  it("mesure l'écart entre le plus ancien et le plus récent", () => {
    const span = eraSpan([
      makeItem({ jersey: { season: "2010-11" } }),
      makeItem({ jersey: { season: "1999-00" } }),
      makeItem({ jersey: { season: "2026" } }),
    ]);
    expect([span?.years, span?.oldest.year, span?.newest.year]).toEqual([27, 1999, 2026]);
  });

  it("exclut les rééditions", () => {
    const span = eraSpan([
      makeItem({ version: "REISSUE", jersey: { season: "1990-91" } }),
      makeItem({ jersey: { season: "2020-21" } }),
      makeItem({ jersey: { season: "2024-25" } }),
    ]);
    expect(span?.years).toBe(4);
  });

  it("ignore une saison illisible", () => {
    expect(eraSpan([makeItem({ jersey: { season: "?" } })])).toBeNull();
  });
});

describe("topMonth", () => {
  it("prend le mois le plus actif, à l'heure de Paris", () => {
    // 31 octobre 23h30 UTC = 1er novembre à Paris
    const items = ["2026-10-31T23:30:00Z", "2026-11-10T12:00:00Z", "2026-05-10T12:00:00Z"].map((d) =>
      makeItem({ createdAt: new Date(d) })
    );
    expect(topMonth(items)).toEqual({ month: 11, count: 2 });
  });

  it("donne null en cas d'égalité", () => {
    expect(topMonth([makeItem({ createdAt: day("2026-03-01") }), makeItem({ createdAt: day("2026-04-01") })])).toBeNull();
  });
});

describe("clubTour", () => {
  it("compte les clubs et les championnats différents", () => {
    const items = [
      makeItem(),
      makeItem(),
      makeItem({ clubId: "inter", leagueId: "serie-a" }),
      makeItem({ clubId: "naples", leagueId: "serie-a" }),
    ];
    expect(clubTour(items)).toEqual({ clubs: 3, leagues: 2 });
  });
});

describe("topPlayer", () => {
  const printed = (playerName: string | null, playerNumber: number | null = null, createdAt = day("2026-06-01")) =>
    makeItem({ playerName, playerNumber, createdAt });

  it("regroupe un nom écrit de plusieurs façons", () => {
    expect(topPlayer([printed(" Mbappé ", 10), printed("MBAPPE", 10)])?.count).toBe(2);
  });

  it("regroupe un nom dans un autre alphabet", () => {
    expect(topPlayer([printed("三笘"), printed("三笘")])?.count).toBe(2);
  });

  it("montre le numéro s'il est le même partout", () => {
    expect(topPlayer([printed("Lacazette", 10), printed("Lacazette", 10)])?.number).toBe(10);
  });

  it("garde le numéro 0", () => {
    expect(topPlayer([printed("Test", 0), printed("Test", 0)])?.number).toBe(0);
  });

  it("cache des numéros différents", () => {
    expect(topPlayer([printed("Lacazette", 10), printed("Lacazette", 91)])?.number).toBeNull();
  });

  it("cache un numéro absent sur un des maillots", () => {
    expect(topPlayer([printed("Lacazette", 10), printed("Lacazette")])?.number).toBeNull();
  });

  it("ignore un numéro sans nom", () => {
    expect(topPlayer([printed(null, 10), printed("  ", 10)])).toBeNull();
  });

  it("ignore un joueur floqué une seule fois", () => {
    expect(topPlayer([printed("Lacazette", 10)])).toBeNull();
  });

  it("départage une égalité par l'ajout le plus récent", () => {
    const items = [
      printed("Juninho", 8, day("2026-01-01")),
      printed("Juninho", 8, day("2026-01-02")),
      printed("Benzema", 10, day("2026-01-01")),
      printed("Benzema", 10, day("2026-03-01")),
    ];
    expect(topPlayer(items)?.name).toBe("BENZEMA");
  });
});

describe("topWish", () => {
  const wish = (jerseyId: string, priority: number, createdAt: Date) => ({
    priority,
    createdAt,
    jersey: makeJersey({ jerseyId }),
  });

  it("prend le coup de cœur avant une envie plus récente", () => {
    const wishes = [wish("a", 1, day("2026-12-01")), wish("b", 2, day("2026-01-01"))];
    expect(topWish(wishes, [])?.jerseyId).toBe("b");
  });

  it("à priorité égale, prend la plus récente", () => {
    const wishes = [wish("a", 1, day("2026-01-01")), wish("b", 1, day("2026-12-01"))];
    expect(topWish(wishes, [])?.jerseyId).toBe("b");
  });

  it("exclut un maillot déjà possédé", () => {
    const owned = [makeItem({ jersey: { jerseyId: "b" } })];
    expect(topWish([wish("a", 1, day("2026-01-01")), wish("b", 2, day("2026-12-01"))], owned)?.jerseyId).toBe("a");
  });

  it("donne null sans envie", () => {
    expect(topWish([], [])).toBeNull();
  });
});
