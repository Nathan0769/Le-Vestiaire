import { describe, it, expect } from "vitest";
import { beatsPercent, profileOneIn } from "@/lib/recap/compare";

describe("beatsPercent", () => {
  it("exclut le membre de sa propre référence", () => {
    // 4 membres, dont lui : il dépasse les 3 autres
    expect(beatsPercent(10, { "1": 3, "10": 1 })).toBe(100);
  });

  it("ne compte pas une égalité comme un dépassement", () => {
    expect(beatsPercent(5, { "1": 2, "5": 3 })).toBe(50);
  });

  it("arrondit à l'entier inférieur", () => {
    expect(beatsPercent(5, { "1": 2, "5": 1, "9": 1 })).toBe(66);
  });

  it("cache un résultat sous 50 %", () => {
    expect(beatsPercent(2, { "1": 1, "2": 1, "9": 2 })).toBeNull();
  });

  it("compare des nombres, pas du texte", () => {
    expect(beatsPercent(10, { "9": 3, "10": 1 })).toBe(100);
  });

  it("donne null pour un membre seul", () => {
    expect(beatsPercent(5, { "5": 1 })).toBeNull();
  });
});

describe("profileOneIn", () => {
  it("donne la fréquence arrondie", () => {
    expect(profileOneIn("printer", { profiledMembers: 251, profiles: { printer: 23 } })).toBe(11);
  });

  it("cache un groupe de 4 membres", () => {
    expect(profileOneIn("keeper", { profiledMembers: 251, profiles: { keeper: 4 } })).toBeNull();
  });

  it("montre un groupe de 5 membres", () => {
    expect(profileOneIn("keeper", { profiledMembers: 250, profiles: { keeper: 5 } })).toBe(50);
  });

  it("cache un profil que personne n'a", () => {
    expect(profileOneIn("keeper", { profiledMembers: 250, profiles: {} })).toBeNull();
  });

  it("n'affiche jamais « 1 sur 1 »", () => {
    expect(profileOneIn("printer", { profiledMembers: 10, profiles: { printer: 9 } })).toBeNull();
  });
});
