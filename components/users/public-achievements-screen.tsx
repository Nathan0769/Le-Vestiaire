import { redirect } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/get-current-user";
import { getTranslations, getLocale } from "next-intl/server";
import { Award } from "lucide-react";
import prisma from "@/lib/prisma";
import { canViewPrivateContent, isBlocked } from "@/lib/follow";
import { PrivateProfileScreen } from "@/components/users/private-profile-screen";
import {
  ACHIEVEMENTS,
  effectiveTier,
  isKnownAchievementKey,
} from "@/lib/achievements/definitions";
import { maybeCheckAllAchievements } from "@/lib/achievements/check";
import { getRarityMap } from "@/lib/achievements/rarity";
import { PublicUserTabs } from "@/components/users/public-user-tabs";
import { hasVisibleGoals } from "@/lib/goals/service";
import { AuthGateBanner } from "@/components/auth/auth-gate-banner";
import { BackButton } from "@/components/ui/back-button";
import { PublicAchievementsView } from "@/components/achievements/public-achievements-view";

interface PublicAchievementsScreenProps {
  userId: string;
  basePath: string;
}

export async function PublicAchievementsScreen({
  userId,
  basePath,
}: PublicAchievementsScreenProps) {
  const currentUser = await getCurrentUser();

  const t = await getTranslations("PublicAchievements");
  const tPublic = await getTranslations("PublicCollection");

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      name: true,
      leaderboardAnonymous: true,
      isPrivate: true,
      lastAchievementsFullCheckAt: true,
    },
  });

  if (!targetUser) notFound();

  if (currentUser && targetUser.id === currentUser.id) {
    redirect({ href: "/achievements", locale: await getLocale() });
  }

  // Blocage dans un sens ou dans l'autre : même règle que les objectifs (les routes de l'app répondent 403 ACCESS_BLOCKED).
  if (currentUser && (await isBlocked(currentUser.id, targetUser.id))) notFound();

  if (!(await canViewPrivateContent(currentUser?.id, targetUser))) {
    return (
      <PrivateProfileScreen
        targetUserId={targetUser.id}
        displayName={targetUser.leaderboardAnonymous ? tPublic("anonymous") : targetUser.username ?? targetUser.name}
        isAnonymous={targetUser.leaderboardAnonymous ?? false}
        currentUserId={currentUser?.id ?? null}
      />
    );
  }

  const isAnonymous = targetUser.leaderboardAnonymous ?? false;

  try {
    await maybeCheckAllAchievements(
      targetUser.id,
      targetUser.lastAchievementsFullCheckAt ?? null,
    );
  } catch (error) {
    console.error("maybeCheckAllAchievements failed for target user:", error);
  }

  const unlocked = (
    await prisma.achievement.findMany({
      where: { userId: targetUser.id },
      orderBy: { unlockedAt: "desc" },
    })
  ).filter((a) => isKnownAchievementKey(a.key));

  const rarity = await getRarityMap();

  const totalCatalog = Object.keys(ACHIEVEMENTS).length;
  const displayName = isAnonymous
    ? tPublic("anonymous")
    : targetUser.username ?? targetUser.name;

  return (
    <div className="p-6 space-y-6 overflow-x-hidden">
      {!currentUser && <AuthGateBanner />}

      <div className="flex items-center gap-4">
        <BackButton href={`${basePath}/collection`} />
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Award className="w-6 h-6 text-primary shrink-0" />
          <h1 className="text-2xl font-semibold truncate">
            {t("title", { name: displayName })}
          </h1>
          <span className="px-3 py-1 bg-primary/20 text-primary rounded-full text-sm font-medium shrink-0">
            {unlocked.length} / {totalCatalog}
          </span>
        </div>
      </div>

      <PublicUserTabs basePath={basePath} showGoals={await hasVisibleGoals(targetUser.id)} />

      <PublicAchievementsView
        unlocked={unlocked.map((u) => ({
          id: u.id,
          key: u.key,
          category: u.category,
          tier: effectiveTier(u.key, u.tier),
          unlockedAt: u.unlockedAt.toISOString(),
          metadata: u.metadata as Record<string, unknown> | null,
        }))}
        rarity={rarity}
      />
    </div>
  );
}
