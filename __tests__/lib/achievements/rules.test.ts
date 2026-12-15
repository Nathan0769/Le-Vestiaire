import { describe, it, expect } from "vitest";
import {
  bestKitTrio,
  countDecades,
  countStartingNumbers,
  hasChristmasGift,
  longestSeasonStreak,
  type SeasonItem,
} from "@/lib/achievements/rules";

const item = (over: Partial<SeasonItem> = {}): SeasonItem => ({
  clubId: "lyon",
  season: "2024-25",
  type: "HOME",
  version: "REPLICA",
  ...over,
});

describe("bestKitTrio", () => {
  it("vaut 0 sans maillot", () => {
    expect(bestKitTrio([])).toBe(0);
  });
  it("vaut 3 avec domicile, extérieur et third d'un club la même saison", () => {
    expect(bestKitTrio([item(), item({ type: "AWAY" }), item({ type: "THIRD" })])).toBe(3);
  });
  it("ne compte pas les doublons", () => {
    expect(bestKitTrio([item(), item(), item({ type: "AWAY" })])).toBe(2);
  });
  it("ignore gardien, 4e maillot et éditions spéciales", () => {
    expect(bestKitTrio([item(), item({ type: "GOALKEEPER" }), item({ type: "FOURTH" }), item({ type: "SPECIAL" })])).toBe(1);
  });
  it("ne mélange ni les saisons ni les clubs", () => {
    expect(bestKitTrio([item(), item({ type: "AWAY", season: "2023-24" }), item({ type: "THIRD", clubId: "milan" })])).toBe(1);
  });
  it("ignore les rééditions", () => {
    expect(bestKitTrio([item(), item({ type: "AWAY" }), item({ type: "THIRD", version: "REISSUE" })])).toBe(2);
  });
});

describe("countStartingNumbers", () => {
  it("compte les numéros différents de 1 à 11 seulement", () => {
    expect(countStartingNumbers([1, 10, 10, 11, 12, 0, null])).toBe(3);
  });
});

describe("longestSeasonStreak", () => {
  const years = (list: number[], clubId = "lyon") =>
    list.map((y) => item({ clubId, season: `${y}-${String(y + 1).slice(2)}` }));

  it("vaut 0 sans maillot", () => {
    expect(longestSeasonStreak([])).toBe(0);
  });
  it("trouve la plus longue suite, quel que soit l'ordre", () => {
    expect(longestSeasonStreak(years([2022, 2018, 2021, 2020, 2019, 2010]))).toBe(5);
  });
  it("compte une saison une seule fois", () => {
    expect(longestSeasonStreak(years([2020, 2020, 2021]))).toBe(2);
  });
  it("ne mélange pas les clubs", () => {
    expect(longestSeasonStreak([...years([2020, 2021]), ...years([2022, 2023], "milan")])).toBe(2);
  });
  it("passe le changement de siècle", () => {
    expect(longestSeasonStreak(years([1998, 1999, 2000]))).toBe(3);
  });
  it("ignore rééditions et saisons illisibles", () => {
    expect(longestSeasonStreak([...years([2020]), item({ season: "2021-22", version: "REISSUE" }), item({ season: "?" })])).toBe(1);
  });
});

describe("countDecades", () => {
  it("compte les décennies par année de début", () => {
    expect(countDecades(["1989-90", "1990-91", "1999-00", "2004", "2025-26"].map((season) => item({ season })))).toBe(4);
  });
  it("ignore les rééditions", () => {
    expect(countDecades([item(), item({ season: "1982", version: "REISSUE" })])).toBe(1);
  });
});

describe("hasChristmasGift", () => {
  const added = (iso: string) => ({ purchaseDate: null, createdAt: new Date(iso) });

  it("accepte le 25 décembre sans date saisie", () => {
    expect(hasChristmasGift([added("2026-12-25T10:00:00Z")])).toBe(true);
  });
  it("inclut les bornes en heure de Paris", () => {
    expect(hasChristmasGift([added("2026-12-19T23:00:00Z")])).toBe(true);
    expect(hasChristmasGift([added("2026-12-19T22:59:00Z")])).toBe(false);
    expect(hasChristmasGift([added("2027-01-06T22:59:00Z")])).toBe(true);
    expect(hasChristmasGift([added("2027-01-06T23:00:00Z")])).toBe(false);
  });
  it("accepte une date saisie d'un Noël passé", () => {
    expect(hasChristmasGift([{ purchaseDate: new Date("2019-12-25"), createdAt: new Date("2026-07-01") }])).toBe(true);
  });
  it("la date saisie l'emporte sur la date d'ajout", () => {
    expect(hasChristmasGift([{ purchaseDate: new Date("2026-06-10"), createdAt: new Date("2026-12-25") }])).toBe(false);
  });
});
