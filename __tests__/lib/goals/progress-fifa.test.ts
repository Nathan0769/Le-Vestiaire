import { describe, it, expect } from "vitest";
import { computeFifaSlots, type CollectionEntry, type CatalogAvailability } from "@/lib/goals/progress";

const entry = (p: Partial<CollectionEntry> & Pick<CollectionEntry, "clubId" | "season">): CollectionEntry => ({
  userJerseyId: `uj-${p.clubId}-${p.season}`,
  jerseyId: `j-${p.clubId}-${p.season}`,
  type: "HOME",
  version: "REPLICA",
  addedAt: new Date("2026-01-01"),
  imageUrl: null,
  ...p,
});

const catalog: CatalogAvailability = {
  clubSeasons: new Map([
    ["japon", new Set(["1998", "2026"])],
    ["guadeloupe", new Set(["2024"])],
  ]),
};

describe("objectif Tour du monde FIFA", () => {
  it("compte 211 cases groupées par confédération", () => {
    const slots = computeFifaSlots([], catalog);
    expect(slots).toHaveLength(211);
    expect(slots.find((s) => s.key === "JPN")?.group).toBe("AFC");
  });

  it("remplit avec un maillot de la sélection, quelle que soit l'année, réédition comprise", () => {
    const vieux = entry({ clubId: "japon", season: "1998", version: "REISSUE" });
    const s = computeFifaSlots([vieux], catalog).find((x) => x.key === "JPN");
    expect(s?.state).toBe("filled");
    expect(s?.badge).toBe(false);
  });

  it("ne compte pas un maillot de Guadeloupe, non membre de la FIFA", () => {
    const slots = computeFifaSlots([entry({ clubId: "guadeloupe", season: "2024" })], catalog);
    expect(slots.filter((s) => s.state === "filled")).toHaveLength(0);
  });

  it("annonce « bientôt au catalogue » pour une sélection absente du catalogue", () => {
    const slots = computeFifaSlots([], catalog);
    expect(slots.find((s) => s.key === "AIA")?.state).toBe("comingSoon");
    expect(slots.find((s) => s.key === "BRA")?.state).toBe("comingSoon");
    expect(slots.find((s) => s.key === "JPN")?.state).toBe("empty");
  });
});
