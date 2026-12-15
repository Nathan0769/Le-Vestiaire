import prisma from "@/lib/prisma";
import type { RecapKind } from "@/types/recap";
import { RECAP_YEAR, SEASON_END, SEASON_START, canPreviewRecap, isRecapVisible } from "./window";

/** Entrée du récap sur l'accueil et la page Collection : son titre, « compte vide », ou rien. */
export type RecapEntry = RecapKind | "EMPTY" | null;

/**
 * Quelques lectures par clé, sans calcul ni écriture : le récap est calculé à l'ouverture de sa page.
 * L'aperçu avant l'ouverture suit la même règle que l'API.
 */
export async function getRecapEntry(user: { id: string; role?: string | null }, now: Date): Promise<RecapEntry> {
  if (!isRecapVisible(now, canPreviewRecap(user, process.env.RECAP_PREVIEW_USER_IDS))) return null;

  const saved = await prisma.yearRecap.findUnique({
    where: { userId_year: { userId: user.id, year: RECAP_YEAR } },
    select: { kind: true },
  });
  if (saved) return saved.kind === "SEASON" ? "SEASON" : "LOCKER";

  const added = await prisma.userJersey.findFirst({
    where: { userId: user.id, createdAt: { gte: SEASON_START, lt: SEASON_END } },
    select: { id: true },
  });
  if (added) return "SEASON";
  return (await prisma.userJersey.findFirst({ where: { userId: user.id }, select: { id: true } })) ? "LOCKER" : "EMPTY";
}
