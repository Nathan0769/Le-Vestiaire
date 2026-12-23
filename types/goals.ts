import type { GoalCardDTO, GoalDetailDTO } from "@/lib/goals/serialize";

/** Réponses objectifs telles que le client les reçoit (dates en texte ISO). */
type Jsonified<T> = Omit<T, "createdAt" | "lastAdvancedAt"> & { createdAt: string; lastAdvancedAt: string | null };

export type GoalCard = Jsonified<GoalCardDTO>;
export type GoalDetail = Jsonified<GoalDetailDTO>;
export type GoalSlot = GoalDetail["slots"][number];
export type GoalJersey = NonNullable<GoalSlot["jersey"]>;
