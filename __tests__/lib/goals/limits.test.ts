import { describe, it, expect } from "vitest";
import { readOnlyGoalIds, canCreateGoal } from "@/lib/goals/limits";

const g = (id: string, kind: string, day: number) => ({ id, kind, createdAt: new Date(Date.UTC(2026, 11, day)) });

describe("limites des objectifs", () => {
  const goals = [g("c2", "CUSTOM", 5), g("p", "FIFA_NATIONS", 1), g("c1", "CUSTOM", 3), g("c3", "CUSTOM", 9)];

  it("un ex-Supporter garde le plus ancien objectif libre modifiable, les autres en lecture seule", () => {
    expect([...readOnlyGoalIds(goals, { supporter: false })].sort()).toEqual(["c2", "c3"]);
  });

  it("un Supporter modifie tout", () => {
    expect(readOnlyGoalIds(goals, { supporter: true }).size).toBe(0);
  });

  it("refuse au-delà de 20 objectifs suivis, tous types", () => {
    const many = Array.from({ length: 20 }, (_, i) => g(`p${i}`, "CLUB_SINCE_2000", 1));
    expect(canCreateGoal(many, "FIFA_NATIONS", { supporter: true })).toBe("GOAL_LIMIT_REACHED");
  });

  it("refuse un 2e objectif libre sans Supporter, l'accepte avec", () => {
    const one = [g("c1", "CUSTOM", 1)];
    expect(canCreateGoal(one, "CUSTOM", { supporter: false })).toBe("GOAL_FREE_LIMIT");
    expect(canCreateGoal(one, "CUSTOM", { supporter: true })).toBeNull();
    expect(canCreateGoal(one, "CHAMPIONS_BIG5", { supporter: false })).toBeNull();
  });
});
