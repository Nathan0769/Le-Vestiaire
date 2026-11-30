import { nanoid } from "nanoid";
import prisma from "@/lib/prisma";
import type { RecapErrorCode } from "./errors";
import { toPublicRecap, type PublicRecap, type RecapVisibility } from "./public";
import type { RecapShareRow } from "./response";
import { recapDataSchema } from "./schema";
import { getRecap, isDuplicateError } from "./store";
import { RECAP_YEAR, recapPhase } from "./window";

/** Lien public d'un récap. Il n'existe que si le membre le crée, et il peut le retirer. */

const SHARE_ID_LENGTH = 12;
const SHARE_ID_PATTERN = /^[A-Za-z0-9_-]{12}$/;

const SHARE_SELECT = {
  id: true,
  showUsername: true,
  showValue: true,
  showPlayer: true,
  revokedAt: true,
} as const;

/** Lien du membre, retiré ou non. Lisible aussi quand le récap est fermé. */
export async function getOwnShare(userId: string): Promise<RecapShareRow | null> {
  return prisma.recapShare.findFirst({
    where: { recap: { userId, year: RECAP_YEAR } },
    select: SHARE_SELECT,
  });
}

/**
 * Crée le lien, ou change ses réglages en gardant son adresse. Après un retrait,
 * l'adresse change : l'ancienne reste morte.
 */
export async function createOrUpdateShare(input: {
  userId: string;
  isPrivate: boolean;
  visibility: RecapVisibility;
  now: Date;
  canPreview: boolean;
}): Promise<{ share: RecapShareRow } | { error: RecapErrorCode }> {
  const { userId, visibility, now, canPreview } = input;

  const recap = await getRecap({ userId, now, canPreview });
  if (recap.status === "HIDDEN") {
    return { error: recapPhase(now) === "CLOSED" ? "RECAP_CLOSED" : "RECAP_NOT_OPEN" };
  }
  if (recap.status === "EMPTY") return { error: "RECAP_EMPTY" };
  // Un aperçu n'est pas enregistré : il n'y a rien à partager.
  if (recap.status === "NOT_READY" || !recap.recapId) return { error: "RECAP_NOT_READY" };
  if (input.isPrivate) return { error: "RECAP_SHARE_PRIVATE" };

  const { recapId } = recap;
  const settings = {
    showUsername: visibility.showUsername,
    showValue: visibility.showValue,
    showPlayer: visibility.showPlayer,
  };
  const updateSettings = () => prisma.recapShare.updateMany({ where: { recapId }, data: settings });

  const revived = await prisma.recapShare.updateMany({
    where: { recapId, revokedAt: { not: null } },
    data: { ...settings, id: nanoid(SHARE_ID_LENGTH), revokedAt: null, createdAt: now },
  });
  if (revived.count === 0 && (await updateSettings()).count === 0) {
    try {
      await prisma.recapShare.create({
        data: { ...settings, id: nanoid(SHARE_ID_LENGTH), recapId },
      });
    } catch (error) {
      // Deux partages simultanés : on garde la première adresse.
      if (!isDuplicateError(error)) throw error;
      await updateSettings();
    }
  }

  const share = await prisma.recapShare.findUniqueOrThrow({
    where: { recapId },
    select: SHARE_SELECT,
  });
  return { share };
}

/** Retire le lien du membre, à tout moment. Sans effet s'il n'y en a pas. */
export async function revokeShare(userId: string, now: Date): Promise<void> {
  await prisma.recapShare.updateMany({
    where: { recap: { userId, year: RECAP_YEAR }, revokedAt: null },
    data: { revokedAt: now },
  });
}

/**
 * Bilan partagé, ou null : adresse inconnue, lien retiré, compte banni ou devenu
 * privé. Vérifié à chaque visite. Ne renvoie jamais l'id du membre.
 */
export async function getPublicRecap(
  id: string,
  viewerId: string | null
): Promise<{ recap: PublicRecap; viewerIsOwner: boolean; updatedAt: Date } | null> {
  if (!SHARE_ID_PATTERN.test(id)) return null;

  const share = await prisma.recapShare.findFirst({
    where: {
      id,
      revokedAt: null,
      recap: { year: RECAP_YEAR, user: { banned: false, isPrivate: false } },
    },
    select: {
      showUsername: true,
      showValue: true,
      showPlayer: true,
      updatedAt: true,
      recap: { select: { data: true, userId: true, user: { select: { username: true } } } },
    },
  });
  if (!share) return null;

  return {
    recap: toPublicRecap(recapDataSchema.parse(share.recap.data), share, share.recap.user.username),
    viewerIsOwner: viewerId === share.recap.userId,
    updatedAt: share.updatedAt,
  };
}
