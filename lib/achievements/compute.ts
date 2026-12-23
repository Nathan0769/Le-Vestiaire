import prisma from "@/lib/prisma";
import { getRatesToEur } from "@/lib/fx";
import { sumPurchasesEur } from "@/lib/purchase-totals";
import { computeGoals, goalInclude } from "@/lib/goals/load";
import {
  bestKitTrio,
  countDecades,
  countStartingNumbers,
  hasChristmasGift,
  longestSeasonStreak,
  type SeasonItem,
} from "./rules";

export async function getUserJerseyCount(userId: string): Promise<number> {
  return prisma.userJersey.count({ where: { userId } });
}

/** 1 si l'utilisateur est supporter actif (plan PRO), 0 sinon. */
export async function getSupporterProgress(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { plan: true },
  });
  return user?.plan === "PRO" ? 1 : 0;
}

/** Valeur d'achat cumulée en EUR : les seuils de succès sont exprimés en euros. */
export async function getUserCollectionValue(userId: string): Promise<number> {
  const [items, rates] = await Promise.all([
    prisma.userJersey.findMany({
      where: { userId, purchasePrice: { not: null } },
      select: { purchasePrice: true, purchaseCurrency: true },
    }),
    getRatesToEur(),
  ]);
  return sumPurchasesEur(items, rates);
}

export async function getUserUniqueClubs(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { clubId: true } } },
  });
  return new Set(rows.map((r) => r.jersey.clubId)).size;
}

export async function getUserUniqueLeagues(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { club: { select: { leagueId: true } } } } },
  });
  return new Set(rows.map((r) => r.jersey.club.leagueId)).size;
}

export async function getUserVintageCount(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { season: true } } },
  });
  return rows.filter((r) => {
    const year = parseInt(r.jersey.season.slice(0, 4), 10);
    return !Number.isNaN(year) && year < 2000;
  }).length;
}

export async function getUserPre1990Count(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { season: true } } },
  });
  return rows.filter((r) => {
    const year = parseInt(r.jersey.season.slice(0, 4), 10);
    return !Number.isNaN(year) && year < 1990;
  }).length;
}

export async function getUserPre1980Count(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { season: true } } },
  });
  return rows.filter((r) => {
    const year = parseInt(r.jersey.season.slice(0, 4), 10);
    return !Number.isNaN(year) && year < 1980;
  }).length;
}

export async function getUserPre2010Count(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { season: true } } },
  });
  return rows.filter((r) => {
    const year = parseInt(r.jersey.season.slice(0, 4), 10);
    return !Number.isNaN(year) && year < 2010;
  }).length;
}

export async function getUserMintCount(userId: string): Promise<number> {
  return prisma.userJersey.count({ where: { userId, condition: "MINT" } });
}

export async function getUserFlockedCount(userId: string): Promise<number> {
  return prisma.userJersey.count({
    where: { userId, playerName: { not: null } },
  });
}

export async function getUserSignedCount(userId: string): Promise<number> {
  return prisma.userJersey.count({ where: { userId, isSigned: true } });
}

export async function getUserMatchWornCount(userId: string): Promise<number> {
  return prisma.userJersey.count({
    where: { userId, version: "MATCH_WORN" },
  });
}

/** Maillots dont la version n'est pas une simple réplique. */
export async function getUserAuthenticCount(userId: string): Promise<number> {
  return prisma.userJersey.count({
    where: { userId, version: { not: "REPLICA" } },
  });
}

export async function getUserCertificateCount(userId: string): Promise<number> {
  return prisma.userJersey.count({
    where: { userId, hasAuthCertificate: true },
  });
}

export async function getUserUniqueBrands(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { brand: true } } },
  });
  return new Set(rows.map((r) => r.jersey.brand)).size;
}

export async function getUserFollowerCount(userId: string): Promise<number> {
  return prisma.follow.count({
    where: { followingId: userId },
  });
}

export async function getUserRatingCount(userId: string): Promise<number> {
  return prisma.rating.count({ where: { userId } });
}

export async function getUserAcceptedProposalCount(userId: string): Promise<number> {
  return prisma.contributionHistory.count({
    where: { userId, action: "APPROVED" },
  });
}

export async function getUserAcceptedDescriptionCount(userId: string): Promise<number> {
  return prisma.descriptionProposal.count({
    where: { userId, status: "APPROVED" },
  });
}

export async function getUserProfileComplete(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatar: true, favoriteClubId: true, bio: true },
  });
  if (!user) return 0;
  return user.avatar && user.favoriteClubId && user.bio ? 1 : 0;
}

export async function getUserAccountAgeDays(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true },
  });
  if (!user) return 0;
  const diffMs = Date.now() - user.createdAt.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export async function getUserGoalkeeperCount(userId: string): Promise<number> {
  return prisma.userJersey.count({
    where: { userId, jersey: { type: "GOALKEEPER" } },
  });
}

export async function getUserWishlistCount(userId: string): Promise<number> {
  return prisma.wishlist.count({ where: { userId } });
}

export async function getUserMaxJerseysPerClub(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: { jersey: { select: { clubId: true } } },
  });
  if (rows.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const r of rows) {
    counts.set(r.jersey.clubId, (counts.get(r.jersey.clubId) ?? 0) + 1);
  }
  return Math.max(...counts.values());
}

export async function getUserIsFounder(userId: string): Promise<number> {
  const founderEmail = process.env.FOUNDER_EMAIL;
  if (!founderEmail) return 0;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  return user?.email === founderEmail ? 1 : 0;
}

async function loadSeasonItems(userId: string): Promise<SeasonItem[]> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: {
      version: true,
      jersey: { select: { clubId: true, season: true, type: true } },
    },
  });
  return rows.map(({ version, jersey }) => ({ version, ...jersey }));
}

export async function getUserBestKitTrio(userId: string): Promise<number> {
  return bestKitTrio(await loadSeasonItems(userId));
}

export async function getUserLongestSeasonStreak(userId: string): Promise<number> {
  return longestSeasonStreak(await loadSeasonItems(userId));
}

export async function getUserDecadeCount(userId: string): Promise<number> {
  return countDecades(await loadSeasonItems(userId));
}

export async function getUserStartingNumbers(userId: string): Promise<number> {
  const rows = await prisma.userJersey.findMany({
    where: { userId, playerNumber: { gte: 1, lte: 11 } },
    select: { playerNumber: true },
  });
  return countStartingNumbers(rows.map((r) => r.playerNumber));
}

export async function getUserChristmasGift(userId: string): Promise<number> {
  const gifts = await prisma.userJersey.findMany({
    where: { userId, isGift: true },
    select: { purchaseDate: true, createdAt: true },
  });
  return hasChristmasGift(gifts) ? 1 : 0;
}

// ---------- Objectifs de collection ----------

type GoalSnapshot = { kind: string; filled: number; achievementTotal: number }[];
const goalSnapshots = new Map<string, Promise<GoalSnapshot>>();

/**
 * État des objectifs suivis, lu une fois pour les 3 succès d'objectifs : `check.ts` les
 * calcule en parallèle, les appels simultanés partagent la même lecture (oubliée à la fin).
 * Sans objectif suivi : une seule requête.
 */
function goalSnapshot(userId: string): Promise<GoalSnapshot> {
  let pending = goalSnapshots.get(userId);
  if (!pending) {
    pending = (async () => {
      const goals = await prisma.goal.findMany({
        where: { userId, kind: { not: "CUSTOM" } },
        include: goalInclude,
      });
      if (goals.length === 0) return [];
      const { computed } = await computeGoals(userId, goals, { today: new Date() });
      return computed.map((c) => ({ kind: c.goal.kind, filled: c.summary.filled, achievementTotal: c.summary.achievementTotal }));
    })().finally(() => goalSnapshots.delete(userId));
    goalSnapshots.set(userId, pending);
  }
  return pending;
}

export async function getChampionsGoalProgress(userId: string): Promise<number> {
  return (await goalSnapshot(userId)).find((g) => g.kind === "CHAMPIONS_BIG5")?.filled ?? 0;
}

export async function getFifaGoalProgress(userId: string): Promise<number> {
  return (await goalSnapshot(userId)).find((g) => g.kind === "FIFA_NATIONS")?.filled ?? 0;
}

/** 1 dès qu'un club suivi a toutes ses cases présentes au catalogue (« bientôt » exclues). */
export async function getClubGoalComplete(userId: string): Promise<number> {
  const clubs = (await goalSnapshot(userId)).filter((g) => g.kind === "CLUB_SINCE_2000");
  return clubs.some((g) => g.achievementTotal > 0 && g.filled >= g.achievementTotal) ? 1 : 0;
}
