import { redirect } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/get-current-user";
import { UserWishlistStats } from "@/components/users/public-wishlist/user-wishlist-stats";
import { UserWishlistGrid } from "@/components/users/public-wishlist/user-wishlist-grid";
import { UserAvatar } from "@/components/profiles/user-avatar";
import { SocialLinksRow } from "@/components/profiles/social-links-row";
import { PublicUserTabs } from "@/components/users/public-user-tabs";
import { hasVisibleGoals } from "@/lib/goals/service";
import { FollowButton } from "@/components/follow/follow-button";
import { AuthGateBanner } from "@/components/auth/auth-gate-banner";
import { BackButton } from "@/components/ui/back-button";
import { SupporterBadge } from "@/components/supporter/supporter-badge";
import { isSupporter } from "@/lib/subscription";
import { cn } from "@/lib/utils";
import { Gift, Heart, EyeOff } from "lucide-react";
import prisma from "@/lib/prisma";
import { canViewPrivateContent, isBlocked } from "@/lib/follow";
import { PrivateProfileScreen } from "@/components/users/private-profile-screen";
import { getR2PresignedUrl, AVATARS_BUCKET } from "@/lib/r2-storage";
import { getTranslations, getLocale } from "next-intl/server";
import type { FollowState } from "@/types/follow";

interface PublicWishlistScreenProps {
  userId: string;
  basePath: string;
}

export async function PublicWishlistScreen({
  userId,
  basePath,
}: PublicWishlistScreenProps) {
  const currentUser = await getCurrentUser();
  const t = await getTranslations("PublicCollection");

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      name: true,
      avatar: true,
      bio: true,
      plan: true,
      avatarFrame: true,
      leaderboardAnonymous: true,
      isPrivate: true,
      favoriteClub: { select: { id: true, name: true } },
      instagramHandle: true,
      twitterHandle: true,
      tiktokHandle: true,
      youtubeHandle: true,
      twitchHandle: true,
    },
  });

  if (!targetUser) notFound();

  if (currentUser && targetUser.id === currentUser.id) {
    redirect({ href: "/wishlist", locale: await getLocale() });
  }

  // Blocage dans un sens ou dans l'autre : même règle que les objectifs (les routes de l'app répondent 403 ACCESS_BLOCKED).
  if (currentUser && (await isBlocked(currentUser.id, targetUser.id))) notFound();

  if (!(await canViewPrivateContent(currentUser?.id, targetUser))) {
    return (
      <PrivateProfileScreen
        targetUserId={targetUser.id}
        displayName={targetUser.leaderboardAnonymous ? t("anonymous") : targetUser.username ?? targetUser.name}
        isAnonymous={targetUser.leaderboardAnonymous ?? false}
        currentUserId={currentUser?.id ?? null}
      />
    );
  }

  let followState: FollowState = "none";
  if (currentUser) {
    const [follow, request] = await Promise.all([
      prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: currentUser.id,
            followingId: targetUser.id,
          },
        },
        select: { id: true },
      }),
      prisma.followRequest.findUnique({
        where: {
          requesterId_targetId: {
            requesterId: currentUser.id,
            targetId: targetUser.id,
          },
        },
        select: { id: true },
      }),
    ]);
    if (follow) followState = "following";
    else if (request) followState = "requested";
  }

  const isAnonymous = targetUser.leaderboardAnonymous ?? false;
  const targetIsSupporter = !isAnonymous && isSupporter(targetUser);
  const displayName = isAnonymous
    ? t("anonymous")
    : targetUser.username ?? targetUser.name;

  let avatarUrl: string | null = null;
  if (!isAnonymous && targetUser.avatar) {
    avatarUrl = await getR2PresignedUrl(AVATARS_BUCKET, targetUser.avatar, 60 * 60);
  }

  const wishlistItems = await prisma.wishlist.findMany({
    where: { userId: targetUser.id },
    select: {
      id: true,
      jerseyId: true,
      priority: true,
      createdAt: true,
      jersey: {
        include: {
          club: { include: { league: true } },
        },
      },
    },
    orderBy: { priority: "desc" },
  });

  const formattedWishlist = wishlistItems.map((item) => ({
    ...item,
    jersey: {
      ...item.jersey,
      retailPrice: item.jersey.retailPrice ? Number(item.jersey.retailPrice) : null,
    },
  }));

  const totalValue = formattedWishlist.reduce(
    (sum, item) => sum + (item.jersey.retailPrice || 0),
    0,
  );

  const leagueStats = formattedWishlist.reduce(
    (acc, item) => {
      const league = item.jersey.club.league.name;
      acc[league] = (acc[league] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const typeStats = formattedWishlist.reduce(
    (acc, item) => {
      acc[item.jersey.type] = (acc[item.jersey.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const priorityStats = formattedWishlist.reduce(
    (acc, item) => {
      acc[item.priority] = (acc[item.priority] || 0) + 1;
      return acc;
    },
    {} as Record<number, number>,
  );

  const stats = {
    total: formattedWishlist.length,
    totalValue: totalValue > 0 ? totalValue : null,
    leagueStats,
    typeStats,
    priorityStats,
  };

  return (
    <div className="p-6 space-y-6 overflow-x-hidden">
      {!currentUser && <AuthGateBanner />}

      <div className="flex items-center gap-4">
        <BackButton href="/leaderboard" />
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Gift className="w-6 h-6 text-primary flex-shrink-0" />
          <h1 className="text-2xl font-semibold truncate">
            {t("wishlistTitle", { name: displayName })}
          </h1>
          <span className="px-3 py-1 bg-primary/20 text-primary rounded-full text-sm font-medium flex-shrink-0">
            {stats.total} {stats.total > 1 ? t("jerseys") : t("jersey")}
          </span>
        </div>
      </div>

      <PublicUserTabs basePath={basePath} showGoals={await hasVisibleGoals(targetUser.id)} />

      <div className="bg-card border border-border rounded-lg p-6">
        <div className="flex items-start gap-4">
          {isAnonymous ? (
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <EyeOff className="w-7 h-7 text-muted-foreground" />
            </div>
          ) : (
            <UserAvatar
              src={avatarUrl || undefined}
              name={targetUser.name}
              size="lg"
              frame={targetUser.avatarFrame}
              isSupporter={targetIsSupporter}
            />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold truncate flex-1 min-w-0 flex items-center gap-2">
                <span className={cn("truncate", targetIsSupporter && "cos-name-gold")}>
                  {displayName}
                </span>
                {targetIsSupporter && <SupporterBadge size="sm" />}
              </h2>
              {currentUser && !isAnonymous && (
                <FollowButton
                  targetUserId={targetUser.id}
                  initialState={followState}
                  source="profile"
                />
              )}
            </div>
            {!isAnonymous && targetUser.favoriteClub && (
              <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                <Heart className="w-4 h-4 text-red-500" />
                {targetUser.favoriteClub.name}
              </p>
            )}
            {!isAnonymous && (
              <div className="mt-2">
                <SocialLinksRow
                  instagramHandle={targetUser.instagramHandle}
                  twitterHandle={targetUser.twitterHandle}
                  tiktokHandle={targetUser.tiktokHandle}
                  youtubeHandle={targetUser.youtubeHandle}
                  twitchHandle={targetUser.twitchHandle}
                />
              </div>
            )}
            {!isAnonymous && targetUser.bio && (
              <p className="text-sm text-muted-foreground mt-2">
                {targetUser.bio}
              </p>
            )}
            {isAnonymous && (
              <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
                <EyeOff className="w-3 h-3" />
                {t("anonymousMessage")}
              </p>
            )}
          </div>
        </div>
      </div>

      <UserWishlistStats stats={stats} />

      {formattedWishlist.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Gift className="w-16 h-16 text-muted-foreground/30 mb-6" />
          <h3 className="text-xl font-medium text-muted-foreground mb-2">
            {t("wishlistEmpty")}
          </h3>
          <p className="text-sm text-muted-foreground max-w-md">
            {t("wishlistEmptyMessage", { name: displayName })}
          </p>
        </div>
      ) : (
        <UserWishlistGrid wishlistItems={formattedWishlist} />
      )}
    </div>
  );
}
