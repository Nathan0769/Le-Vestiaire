import { describe, expect, it } from "vitest";
import { sortSlotsForDisplay } from "@/lib/goals/display-order";

const slot = (label: string, group = "UEFA", key = label) => ({ key, label, group });

describe("sortSlotsForDisplay", () => {
  it("trie les sélections par nom affiché selon la langue, accents compris", () => {
    const slots = [slot("Écosse"), slot("Allemagne"), slot("Espagne"), slot("Albanie")];
    expect(sortSlotsForDisplay("FIFA_NATIONS", slots, "fr").map((s) => s.label)).toEqual([
      "Albanie",
      "Allemagne",
      "Écosse",
      "Espagne",
    ]);
  });

  it("affiche et trie les sélections dans la langue de la page (allemand)", () => {
    const slots = [slot("Albanie", "UEFA", "ALB"), slot("Allemagne", "UEFA", "GER"), slot("Andorre", "UEFA", "AND")];
    expect(sortSlotsForDisplay("FIFA_NATIONS", slots, "de").map((s) => s.label)).toEqual([
      "Albanien",
      "Andorra",
      "Deutschland",
    ]);
  });

  it("ne réordonne pas les autres objectifs (saisons, cases libres)", () => {
    const slots = [slot("Lisbonne"), slot("Glasgow")];
    expect(sortSlotsForDisplay("CUSTOM", slots, "fr").map((s) => s.label)).toEqual(["Lisbonne", "Glasgow"]);
  });
});
