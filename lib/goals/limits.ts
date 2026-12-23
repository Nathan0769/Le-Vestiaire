import { MAX_FOLLOWED_GOALS, MAX_FREE_CUSTOM_GOALS } from "@/lib/goals/rules";

interface GoalLike {
  id: string;
  kind: string;
  createdAt: Date;
}

const oldestFirst = (a: GoalLike, b: GoalLike) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);

/**
 * Objectifs libres en trop d'un non-Supporter (fin d'abonnement) : lecture seule.
 * Les plus anciens restent modifiables, dans la limite gratuite. Rien n'est supprimé.
 */
export function readOnlyGoalIds(goals: GoalLike[], { supporter }: { supporter: boolean }): Set<string> {
  if (supporter) return new Set();
  const custom = goals.filter((g) => g.kind === "CUSTOM").sort(oldestFirst);
  return new Set(custom.slice(MAX_FREE_CUSTOM_GOALS).map((g) => g.id));
}

export type CreateRefusal = "GOAL_LIMIT_REACHED" | "GOAL_FREE_LIMIT";

/** Refus éventuel de création d'un objectif de type `kind`, d'après ceux déjà suivis. */
export function canCreateGoal(goals: GoalLike[], kind: string, { supporter }: { supporter: boolean }): CreateRefusal | null {
  if (goals.length >= MAX_FOLLOWED_GOALS) return "GOAL_LIMIT_REACHED";
  if (kind === "CUSTOM" && !supporter && goals.filter((g) => g.kind === "CUSTOM").length >= MAX_FREE_CUSTOM_GOALS) {
    return "GOAL_FREE_LIMIT";
  }
  return null;
}
