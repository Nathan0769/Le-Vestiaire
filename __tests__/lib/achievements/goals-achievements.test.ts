import { describe, it, expect } from "vitest";
import { ACHIEVEMENTS } from "@/lib/achievements/definitions";
import { CHAMPIONS_BIG5 } from "@/lib/goals/champions-big5";
import { FIFA_MEMBER_COUNT } from "@/lib/goals/fifa-members";

describe("succès des objectifs", () => {
  it("Champions des 5 grands : Platine, toutes les cases", () => {
    expect(ACHIEVEMENTS["goals.champions_big5"]).toMatchObject({ tier: "PLATINUM", threshold: CHAMPIONS_BIG5.length, triggers: ["collection.add"] });
  });

  it("Tour du monde FIFA : Légende, caché, 211 sélections", () => {
    expect(ACHIEVEMENTS["goals.fifa_nations"]).toMatchObject({ tier: "LEGEND", hidden: true, threshold: FIFA_MEMBER_COUNT, triggers: ["collection.add"] });
  });

  it("Fidèle depuis 2000 : Or, un club suivi complet", () => {
    expect(ACHIEVEMENTS["goals.club_since_2000"]).toMatchObject({ tier: "GOLD", threshold: 1, triggers: ["collection.add"] });
  });
});
