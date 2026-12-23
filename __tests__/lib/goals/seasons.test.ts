import { describe, it, expect } from "vitest";
import { clubGoalSeasons, seasonStartYear } from "@/lib/goals/seasons";

describe("saisons de l'objectif « mon club »", () => {
  it("va de 2000-01 à la saison en cours pour un club", () => {
    const seasons = clubGoalSeasons({ yearly: false, today: new Date("2026-12-23T12:00:00Z") });
    expect(seasons[0]).toBe("2000-01");
    expect(seasons[seasons.length - 1]).toBe("2026-27");
    expect(seasons).toHaveLength(27);
  });

  it("garde la saison précédente avant le 1er juillet", () => {
    const seasons = clubGoalSeasons({ yearly: false, today: new Date("2027-06-30T12:00:00Z") });
    expect(seasons[seasons.length - 1]).toBe("2026-27");
  });

  it("passe à la nouvelle saison le 1er juillet", () => {
    const seasons = clubGoalSeasons({ yearly: false, today: new Date("2027-07-01T12:00:00Z") });
    expect(seasons[seasons.length - 1]).toBe("2027-28");
  });

  it("compte en années de 2000 à l'année en cours (sélection, championnat sur l'année civile)", () => {
    const seasons = clubGoalSeasons({ yearly: true, today: new Date("2026-12-23T12:00:00Z") });
    expect(seasons[0]).toBe("2000");
    expect(seasons[seasons.length - 1]).toBe("2026");
    expect(seasons).toHaveLength(27);
  });
});

describe("année de début d'une saison", () => {
  it("lit les deux formats du catalogue", () => {
    expect(seasonStartYear("2024-25")).toBe(2024);
    expect(seasonStartYear("2024")).toBe(2024);
  });

  it("renvoie null pour un format inconnu", () => {
    expect(seasonStartYear("saison 24")).toBeNull();
  });
});
