import { describe, it, expect } from "vitest";
import { computeCustomSlots, type CollectionEntry, type CustomSlotInput } from "@/lib/goals/progress";

let n = 0;
const entry = (p: Partial<CollectionEntry> & Pick<CollectionEntry, "jerseyId">): CollectionEntry => {
  n += 1;
  return { userJerseyId: `uj${n}`, clubId: "c", season: "2023-24", type: "HOME", version: "REPLICA", addedAt: new Date(Date.UTC(2026, 0, n)), imageUrl: null, ...p };
};

const slot = (p: Partial<CustomSlotInput>): CustomSlotInput => ({
  id: `s${(n += 1)}`,
  label: "Lisbonne",
  position: 0,
  jerseyId: null,
  userJerseyId: null,
  ...p,
});

describe("objectif libre", () => {
  it("garde l'ordre des cases et leur nom", () => {
    const out = computeCustomSlots([], [slot({ label: "Tokyo", position: 1 }), slot({ label: "Naples", position: 0 })]);
    expect(out.map((s) => s.label)).toEqual(["Naples", "Tokyo"]);
    expect(out.every((s) => s.state === "empty")).toBe(true);
  });

  it("affiche le maillot placé à la main en priorité", () => {
    const vise = entry({ jerseyId: "benfica-24" });
    const place = entry({ jerseyId: "sporting-24" });
    const [s] = computeCustomSlots([vise, place], [slot({ jerseyId: "benfica-24", userJerseyId: place.userJerseyId })]);
    expect(s.state).toBe("filled");
    expect(s.displayed?.userJerseyId).toBe(place.userJerseyId);
  });

  it("se remplit seule avec le plus récent maillot égal au maillot visé", () => {
    const ancien = entry({ jerseyId: "benfica-24" });
    const recent = entry({ jerseyId: "benfica-24" });
    const [s] = computeCustomSlots([ancien, recent], [slot({ jerseyId: "benfica-24" })]);
    expect(s.displayed?.userJerseyId).toBe(recent.userJerseyId);
    expect(s.targetJerseyId).toBe("benfica-24");
  });

  it("reste vide et garde son nom quand le maillot placé n'est plus dans la collection", () => {
    const [s] = computeCustomSlots([], [slot({ label: "Glasgow", userJerseyId: "retire" })]);
    expect(s.state).toBe("empty");
    expect(s.label).toBe("Glasgow");
  });
});
