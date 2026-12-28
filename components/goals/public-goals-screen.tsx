import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Target } from "lucide-react";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/get-current-user";
import { isLocale, defaultLocale } from "@/i18n/locales";
import { goalAccess } from "@/lib/goals/visibility";
import { goalDetail, publicGoals } from "@/lib/goals/service";
import { PrivateProfileScreen } from "@/components/users/private-profile-screen";
import { PublicUserTabs } from "@/components/users/public-user-tabs";
import { AuthGateBanner } from "@/components/auth/auth-gate-banner";
import { BackButton } from "@/components/ui/back-button";
import { GoalCard } from "@/components/goals/goal-card";
import { GoalDetailView } from "@/components/goals/goal-detail-view";
import type { GoalCard as GoalCardData, GoalDetail } from "@/types/goals";

interface Props {
  userId: string;
  /** Avec la langue (`/en/u/nathan`, sans préfixe en français), comme les autres onglets du profil public. */
  basePath: string;
  goalId?: string;
}

/**
 * Objectifs publics d'un membre, liste ou détail. Même règle que sa collection publique,
 * plus le blocage ; un objectif privé ou d'un autre membre répond 404.
 */
export async function PublicGoalsScreen({ userId, basePath, goalId }: Props) {
  const currentUser = await getCurrentUser();
  const t = await getTranslations("Goals.public");
  const tPublic = await getTranslations("PublicCollection");
  const raw = await getLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, name: true, leaderboardAnonymous: true, isPrivate: true },
  });
  if (!target) notFound();

  const access = await goalAccess(currentUser?.id ?? null, target);
  if (access === "owner") redirect(goalId ? `/collection/goals/${goalId}` : "/collection/goals");
  if (access === "blocked") notFound();
  const displayName = target.leaderboardAnonymous ? tPublic("anonymous") : target.username ?? target.name;
  if (access === "private") {
    return (
      <PrivateProfileScreen
        targetUserId={target.id}
        displayName={displayName}
        isAnonymous={target.leaderboardAnonymous ?? false}
        currentUserId={currentUser?.id ?? null}
      />
    );
  }

  const today = new Date();
  // Liens internes sans la langue : le Link localisé l'ajoute.
  const relBase = basePath.replace(/^\/[a-z]{2}(?=\/)/, "");
  let cards: GoalCardData[] | null = null;
  let detail: GoalDetail | null = null;
  if (goalId) {
    const owner = await prisma.goal.findUnique({ where: { id: goalId }, select: { userId: true } });
    if (!owner || owner.userId !== target.id) notFound();
    const result = await goalDetail(goalId, currentUser?.id ?? null, { locale, today });
    if (result.status !== "ok") notFound();
    detail = JSON.parse(JSON.stringify(result.goal)) as GoalDetail;
  } else {
    cards = JSON.parse(JSON.stringify(await publicGoals(target.id, { locale, today }))) as GoalCardData[];
  }

  return (
    <div className="space-y-6 overflow-x-hidden p-6">
      {!currentUser && <AuthGateBanner />}
      <div className="flex items-center gap-4">
        <BackButton href={goalId ? `${basePath}/goals` : `${basePath}/collection`} />
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Target className="h-6 w-6 shrink-0 text-primary" />
          <h1 className="truncate text-2xl font-semibold">{t("title", { name: displayName })}</h1>
        </div>
      </div>
      <PublicUserTabs basePath={basePath} showGoals />
      {detail ? (
        <GoalDetailView goal={detail} owner={false} />
      ) : cards && cards.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((g) => (
            <GoalCard key={g.id} goal={g} href={`${relBase}/goals/${g.id}`} />
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </div>
  );
}
