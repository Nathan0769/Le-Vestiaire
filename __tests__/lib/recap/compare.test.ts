import { describe, it, expect } from "vitest";
import { additionsHistogram, profileOneIn, topPercent } from "@/lib/recap/compare";

describe("topPercent", () => {
  it("place le meilleur d'un grand groupe dans le top 1 %", () => {
    // 500 membres, il est seul en tête : 1 sur 500, arrondi à 1 %
    expect(topPercent(40, { "1": 499, "40": 1 })).toBe(1);
  });

  it("arrondit au pourcentage supérieur, jamais à 0", () => {
    // 3e sur 200 : 1,5 % devient 2 %
    expect(topPercent(30, { "1": 197, "30": 1, "35": 1, "40": 1 })).toBe(2);
  });

  it("compte une égalité avec les membres à égalité", () => {
    // 3 membres à 5 sur 5 : top 60 %, trop peu flatteur
    expect(topPercent(5, { "1": 2, "5": 3 })).toBeNull();
  });

  it("montre le top 50 %, cache au-delà", () => {
    expect(topPercent(5, { "1": 2, "5": 2 })).toBe(50);
    expect(topPercent(5, { "1": 1, "5": 2 })).toBeNull();
  });

  it("compare des nombres, pas du texte", () => {
    expect(topPercent(10, { "9": 3, "10": 1 })).toBe(25);
  });

  it("donne null pour un membre seul", () => {
    expect(topPercent(5, { "5": 1 })).toBeNull();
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

describe("additionsHistogram", () => {
  it("regroupe les membres par nombre d'ajouts, sans les membres à 0", () => {
    expect(additionsHistogram([3, 1, 3, 0, 12])).toEqual({ "1": 1, "3": 2, "12": 1 });
  });
});
