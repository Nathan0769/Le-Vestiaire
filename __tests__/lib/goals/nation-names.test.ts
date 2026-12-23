import { describe, expect, it } from "vitest";
import { nationDisplayName } from "@/lib/goals/nation-names";
import { FIFA_MEMBERS } from "@/lib/goals/fifa-members";

describe("nationDisplayName", () => {
  it("traduit une sélection dans la langue affichée", () => {
    expect(nationDisplayName("GER", "de", "Allemagne")).toBe("Deutschland");
  });

  it("prend la table maison pour les sélections sans code pays (Écosse)", () => {
    expect(nationDisplayName("SCO", "de", "Écosse")).toBe("Schottland");
  });

  it("garde le nom français en français", () => {
    expect(nationDisplayName("MYA", "fr", "Birmanie")).toBe("Birmanie");
  });

  it("retire la précision entre parenthèses d'Intl", () => {
    expect(nationDisplayName("MYA", "en", "Birmanie")).toBe("Myanmar");
  });

  it("revient au nom français pour un code inconnu", () => {
    expect(nationDisplayName("XXX", "de", "Nulle part")).toBe("Nulle part");
  });

  // Le français garde le nom envoyé par le serveur : seules les 6 autres langues sont traduites.
  it("traduit chacune des 211 sélections dans les 6 autres langues", () => {
    for (const locale of ["en", "de", "es", "it", "nl", "pt"]) {
      const missing = FIFA_MEMBERS.filter((m) => nationDisplayName(m.code, locale, "") === "").map((m) => m.code);
      expect({ locale, missing }).toEqual({ locale, missing: [] });
    }
  });
});
