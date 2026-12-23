import { describe, it, expect } from "vitest";
import { computeClubSlots, type CollectionEntry, type CatalogAvailability } from "@/lib/goals/progress";

let n = 0;
const entry = (p: Partial<CollectionEntry> & Pick<CollectionEntry, "clubId" | "season">): CollectionEntry => {
  n += 1;
  return { userJerseyId: `uj${n}`, jerseyId: `j${n}`, type: "HOME", version: "REPLICA", addedAt: new Date(Date.UTC(2026, 0, n)), imageUrl: null, ...p };
};

const today = new Date("2026-12-23T12:00:00Z");
const allLyonSeasons = Array.from({ length: 27 }, (_, i) => `${2000 + i}-${String(2001 + i).slice(2)}`);

const catalog: CatalogAvailability = {
  clubSeasons: new Map([
    ["lyon", new Set(allLyonSeasons.filter((s) => s !== "2003-04"))],
    ["japon", new Set(["2002", "2006", "2026"])],
  ]),
};

describe("objectif « mon club depuis 2000 »", () => {
  it("a une case par saison, de 2000-01 à la saison en cours", () => {
    const slots = computeClubSlots([], catalog, { clubId: "lyon", today });
    expect(slots.map((s) => s.key)).toEqual(allLyonSeasons);
  });

  it("remplit la saison avec un maillot du club de cette saison", () => {
    const m = entry({ clubId: "lyon", season: "2004-05", type: "AWAY" });
    const s = computeClubSlots([m], catalog, { clubId: "lyon", today }).find((x) => x.key === "2004-05");
    expect(s?.state).toBe("filled");
    expect(s?.displayed?.userJerseyId).toBe(m.userJerseyId);
  });

  it("ne remplit pas une saison avec une réédition", () => {
    const m = entry({ clubId: "lyon", season: "2004-05", version: "REISSUE" });
    const s = computeClubSlots([m], catalog, { clubId: "lyon", today }).find((x) => x.key === "2004-05");
    expect(s?.state).toBe("empty");
  });

  it("annonce « bientôt au catalogue » pour une saison absente du catalogue", () => {
    const s = computeClubSlots([], catalog, { clubId: "lyon", today }).find((x) => x.key === "2003-04");
    expect(s?.state).toBe("comingSoon");
  });

  it("compte en années quand le catalogue du club est en années (sélection)", () => {
    const m = entry({ clubId: "japon", season: "2006" });
    const slots = computeClubSlots([m], catalog, { clubId: "japon", today });
    expect(slots[0].key).toBe("2000");
    expect(slots[slots.length - 1].key).toBe("2026");
    expect(slots.find((s) => s.key === "2006")?.state).toBe("filled");
    expect(slots.find((s) => s.key === "2001")?.state).toBe("comingSoon");
  });
});
