import { describe, it, expect } from "vitest";
import { slotDuplicateOf, type DuplicateCheckSlot } from "@/lib/goals/slot-duplicate";

const ref = (jerseyId: string) => ({ jerseyId });

const slots: DuplicateCheckSlot[] = [
  { slotId: "porto", label: "Porto", suggestedJersey: ref("lyon-2008-home"), jersey: null },
  { slotId: "lisbonne", label: "Lisbonne", suggestedJersey: null, jersey: ref("lyon-2010-home") },
  { slotId: "vide", label: "Vide", suggestedJersey: null, jersey: null },
];

describe("slotDuplicateOf", () => {
  it("signale le maillot visé par une autre case", () => {
    expect(slotDuplicateOf("lyon-2008-home", slots, null)).toEqual({ slotId: "porto", label: "Porto" });
  });

  it("signale le maillot affiché par une autre case (exemplaire lié)", () => {
    expect(slotDuplicateOf("lyon-2010-home", slots, null)).toEqual({ slotId: "lisbonne", label: "Lisbonne" });
  });

  it("ne compte pas la case en cours de modification", () => {
    expect(slotDuplicateOf("lyon-2008-home", slots, "porto")).toBeNull();
  });

  it("aucun maillot choisi : pas de doublon", () => {
    expect(slotDuplicateOf(null, slots, null)).toBeNull();
  });

  it("maillot libre : pas de doublon", () => {
    expect(slotDuplicateOf("real-2017-home", slots, null)).toBeNull();
  });
});
