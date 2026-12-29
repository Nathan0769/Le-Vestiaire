import { redirect } from "@/i18n/routing";
import { buildAuthUrl } from "@/lib/auth-gate";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/site-url";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/get-current-user";
import {
  ACHIEVEMENTS,
  effectiveTier,
  isKnownAchievementKey,
} from "@/lib/achievements/definitions";
import { checkAllAchievements } from "@/lib/achievements/check";
import { getRarityMap } from "@/lib/achievements/rarity";
import { createProgressCache } from "@/lib/achievements/progress-cache";
import { AchievementsPageClient } from "@/components/achievements/achievements-page-client";
import type { AchievementsResponse } from "@/hooks/useAchievements";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: pageAlternates(locale, "/achievements") };
}

export default async function AchievementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect({ href: buildAuthUrl("login", "/achievements"), locale: await getLocale() });

  let newlyUnlocked: Array<{ key: string; category: string; tier: string | null }> = [];
  try {
    const created = await checkAllAchievements(user.id);
    newlyUnlocked = created.map((a) => ({
      key: a.key,
      category: a.category,
      tier: a.tier,
    }));
  } catch (error) {
    console.error("checkAllAchievements failed on page load:", error);
  }

  const unlocked = (
    await prisma.achievement.findMany({
      where: { userId: user.id },
      orderBy: { unlockedAt: "desc" },
    })
  ).filter((a) => isKnownAchievementKey(a.key));
  const unlockedKeys = new Set(unlocked.map((a) => a.key));

  const inProgressEntries = Object.entries(ACHIEVEMENTS).filter(
    ([key, def]) => !unlockedKeys.has(key) && !def.hidden
  );

  const getProgress = createProgressCache(user.id);
  const inProgress = await Promise.all(
    inProgressEntries.map(async ([key, def]) => {
      const currentProgress = await getProgress(def.computeProgress);
      return {
        key,
        category: def.category,
        tier: def.tier ?? null,
        currentProgress,
        threshold: def.threshold,
        percentage: Math.min(100, Math.round((currentProgress / def.threshold) * 100)),
        i18nKey: def.i18nKey,
      };
    })
  );

  const hiddenLocked = Object.entries(ACHIEVEMENTS).filter(
    ([key, def]) => !unlockedKeys.has(key) && def.hidden
  ).length;

  const rarity = await getRarityMap();

  // Marquer comme vus (fire and forget)
  prisma.user
    .update({
      where: { id: user.id },
      data: { lastAchievementsSeenAt: new Date() },
    })
    .catch((e) => console.error("Failed to mark achievements seen:", e));

  const data: AchievementsResponse = {
    unlocked: unlocked.map((u) => ({
      id: u.id,
      key: u.key,
      category: u.category,
      tier: effectiveTier(u.key, u.tier),
      unlockedAt: u.unlockedAt.toISOString(),
      metadata: u.metadata as Record<string, unknown> | null,
      isSecret: ACHIEVEMENTS[u.key]?.hidden === true,
    })),
    inProgress,
    hiddenLocked,
    rarity,
  };

  return <AchievementsPageClient data={data} newlyUnlocked={newlyUnlocked} />;
}
