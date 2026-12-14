import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { cutoutUrl, NO_CUTOUTS, type RecapCutouts } from "./cutouts";
import type { RecapDb } from "./db";
import { chunk, safeImageUrl } from "./load-helpers";
import type { RecapJersey, RecapMember } from "./types";

/** Membres chargés par lot, pour ne pas saturer la base au calcul du 1er janvier. */
export const RECAP_BATCH_SIZE = 50;

export const JERSEY_SELECT = {
  id: true,
  name: true,
  season: true,
  type: true,
  imageUrl: true,
  club: { select: { id: true, name: true, primaryColor: true, leagueId: true } },
} satisfies Prisma.JerseySelect;

type JerseyRow = Prisma.JerseyGetPayload<{ select: typeof JERSEY_SELECT }>;

export function toRecapJersey(jersey: JerseyRow, cutouts: RecapCutouts): RecapJersey {
  return {
    jerseyId: jersey.id,
    name: jersey.name,
    clubName: jersey.club.name,
    season: jersey.season,
    type: jersey.type,
    imageUrl: safeImageUrl(jersey.imageUrl),
    // Sans détourage, la photo s'affiche dans un cadre blanc.
    cutoutUrl: cutouts.ids.has(jersey.id) ? cutoutUrl(cutouts.base, jersey.id) : null,
  };
}

/** Collections et envies, par lots. Comptes bannis exclus. Aucune note, photo, offre ni réservation. */
export async function loadRecapMembers(
  userIds: string[],
  cutouts: RecapCutouts = NO_CUTOUTS,
  db: RecapDb = prisma
): Promise<RecapMember[]> {
  const members: RecapMember[] = [];
  for (const ids of chunk([...new Set(userIds)], RECAP_BATCH_SIZE)) {
    const users = await db.user.findMany({
      where: { id: { in: ids }, banned: false },
      select: {
        id: true,
        currency: true,
        favoriteClubId: true,
        collection: {
          select: {
            id: true,
            createdAt: true,
            condition: true,
            version: true,
            hasLongSleeves: true,
            isSigned: true,
            hasAuthCertificate: true,
            playerName: true,
            playerNumber: true,
            isGift: true,
            isFromMysteryBox: true,
            purchasePrice: true,
            purchaseCurrency: true,
            jersey: { select: JERSEY_SELECT },
          },
        },
        wishlist: { select: { priority: true, createdAt: true, jersey: { select: JERSEY_SELECT } } },
      },
    });

    for (const { id, collection, wishlist, ...user } of users) {
      members.push({
        userId: id,
        ...user,
        items: collection.map(({ jersey, purchasePrice, ...item }) => ({
          ...item,
          purchasePrice: purchasePrice === null ? null : Number(purchasePrice),
          clubId: jersey.club.id,
          clubColor: jersey.club.primaryColor,
          leagueId: jersey.club.leagueId,
          jersey: toRecapJersey(jersey, cutouts),
        })),
        wishes: wishlist.map(({ jersey, ...wish }) => ({ ...wish, jersey: toRecapJersey(jersey, cutouts) })),
      });
    }
  }
  return members;
}
