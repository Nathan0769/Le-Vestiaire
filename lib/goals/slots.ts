import type { Prisma } from "@prisma/client";
import { MAX_SLOTS_PER_CUSTOM } from "@/lib/goals/rules";

export type SlotRefusal = "JERSEY_NOT_FOUND" | "COLLECTION_ITEM_NOT_FOUND" | "GOAL_SLOT_DUPLICATE" | "GOAL_SLOT_LIMIT";

/**
 * Vérifie le maillot visé (existe au catalogue), le maillot placé (appartient au membre) et
 * qu'aucun des deux n'est déjà dans une autre case de cet objectif. `slotId` : case modifiée.
 */
export async function checkSlotTargets(
  tx: Prisma.TransactionClient,
  { userId, goalId, slotId, jerseyId, userJerseyId }: { userId: string; goalId: string; slotId?: string; jerseyId?: string | null; userJerseyId?: string | null }
): Promise<SlotRefusal | null> {
  if (jerseyId) {
    const jersey = await tx.jersey.findUnique({ where: { id: jerseyId }, select: { id: true } });
    if (!jersey) return "JERSEY_NOT_FOUND";
  }
  if (userJerseyId) {
    const item = await tx.userJersey.findUnique({ where: { id: userJerseyId }, select: { userId: true } });
    // Maillot d'un autre membre : même réponse qu'un maillot absent, rien n'est révélé.
    if (!item || item.userId !== userId) return "COLLECTION_ITEM_NOT_FOUND";
  }
  const same: Prisma.GoalSlotWhereInput[] = [];
  if (jerseyId) same.push({ jerseyId });
  if (userJerseyId) same.push({ userJerseyId });
  if (same.length > 0) {
    const dup = await tx.goalSlot.findFirst({
      where: { goalId, OR: same, ...(slotId ? { NOT: { id: slotId } } : {}) },
      select: { id: true },
    });
    if (dup) return "GOAL_SLOT_DUPLICATE";
  }
  return null;
}

export async function slotLimitReached(tx: Prisma.TransactionClient, goalId: string): Promise<boolean> {
  return (await tx.goalSlot.count({ where: { goalId } })) >= MAX_SLOTS_PER_CUSTOM;
}
