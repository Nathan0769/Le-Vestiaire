import { describe, it, expect } from "vitest";
import {
  MAX_FOLLOWED_GOALS,
  MAX_FREE_CUSTOM_GOALS,
  MAX_SLOTS_PER_CUSTOM,
  GOAL_TITLE_MAX,
  SLOT_LABEL_MAX,
  goalTitleSchema,
  slotLabelSchema,
} from "@/lib/goals/rules";

describe("limites des objectifs", () => {
  it("fixe les limites du spec", () => {
    expect([MAX_FOLLOWED_GOALS, MAX_FREE_CUSTOM_GOALS, MAX_SLOTS_PER_CUSTOM]).toEqual([20, 1, 100]);
    expect([GOAL_TITLE_MAX, SLOT_LABEL_MAX]).toEqual([60, 40]);
  });
});

describe("titre d'un objectif libre", () => {
  it("accepte un titre et retire les espaces autour", () => {
    expect(goalTitleSchema.parse("  Mes voyages  ")).toBe("Mes voyages");
  });

  it("refuse un titre vide une fois les espaces retirés", () => {
    expect(goalTitleSchema.safeParse("   ").success).toBe(false);
  });

  it("refuse un titre de plus de 60 caractères", () => {
    expect(goalTitleSchema.safeParse("a".repeat(61)).success).toBe(false);
    expect(goalTitleSchema.safeParse("a".repeat(60)).success).toBe(true);
  });

  it("refuse le HTML", () => {
    expect(goalTitleSchema.safeParse("<b>Voyages</b>").success).toBe(false);
  });

  it("refuse les caractères de contrôle", () => {
    expect(goalTitleSchema.safeParse("Voy\u0000ages").success).toBe(false);
    expect(goalTitleSchema.safeParse("Voy\nages").success).toBe(false);
  });
});

describe("nom d'une case", () => {
  it("accepte les accents, apostrophes et chiffres", () => {
    expect(slotLabelSchema.parse("Offert par mon père (2019)")).toBe("Offert par mon père (2019)");
  });

  it("refuse plus de 40 caractères", () => {
    expect(slotLabelSchema.safeParse("a".repeat(41)).success).toBe(false);
  });

  it("refuse le HTML", () => {
    expect(slotLabelSchema.safeParse("<script>alert(1)</script>").success).toBe(false);
  });
});
