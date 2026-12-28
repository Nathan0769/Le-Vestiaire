"use client";

import { Card, CardContent } from "@/components/ui/card";
import { localizedPath } from "@/lib/site-url";
import { UserAvatar } from "@/components/profiles/user-avatar";
import { Badge } from "@/components/ui/badge";
import { SupporterBadge } from "@/components/supporter/supporter-badge";
import { cn } from "@/lib/utils";
import { Trophy, Medal, Heart } from "lucide-react";
import type { LeaderboardEntry } from "@/types/leaderboard";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useChristmasSeason } from "@/hooks/useChristmasSeason";
import { SantaHat } from "@/components/seasonal/santa-hat";

interface LeaderboardCardProps {
  entry: LeaderboardEntry;
  category: string;
  isCurrentUser?: boolean;
}

export function LeaderboardCard({
  entry,
  category,
  isCurrentUser = false,
}: LeaderboardCardProps) {
  const t = useTranslations("Leaderboard.card");
  const locale = useLocale();
  const getRankIcon = (rank: number) => {
    switch (rank) {
      case 1:
        return <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-yellow-500" />;
      case 2:
        return <Medal className="w-5 h-5 sm:w-6 sm:h-6 text-gray-400" />;
      case 3:
        return <Medal className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600" />;
      default:
        return null;
    }
  };

  const getRankBadgeColor = (rank: number, onCarbon: boolean) => {
    // La ligne Supporter a un fond carbone sombre : le texte foncé du podium y devient illisible
    if (onCarbon) {
      switch (rank) {
        case 1:
          return "bg-yellow-500/25 text-yellow-300 border-yellow-500/60";
        case 2:
          return "bg-gray-300/20 text-gray-100 border-gray-300/60";
        case 3:
          return "bg-amber-600/30 text-amber-300 border-amber-500/60";
      }
    }
    switch (rank) {
      case 1:
        return "bg-yellow-500/20 text-yellow-700 border-yellow-300";
      case 2:
        return "bg-gray-400/20 text-gray-700 border-gray-300";
      case 3:
        return "bg-amber-600/20 text-amber-700 border-amber-300";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const getPodiumBorderClass = (rank: number) => {
    switch (rank) {
      case 1:
        return "ring-2 ring-yellow-500 shadow-lg shadow-yellow-500/20";
      case 2:
        return "ring-2 ring-gray-400 shadow-lg shadow-gray-400/20";
      case 3:
        return "ring-2 ring-amber-600 shadow-lg shadow-amber-600/20";
      default:
        return "";
    }
  };

  const getScoreColorClass = (rank: number) => {
    switch (rank) {
      case 1:
        return "text-yellow-600 dark:text-yellow-500";
      case 2:
        return "text-gray-600 dark:text-gray-400";
      case 3:
        return "text-amber-600 dark:text-amber-500";
      default:
        return "text-primary";
    }
  };

  const getScoreLabel = () => {
    switch (category) {
      case "collection_size":
        return `${entry.score} ${entry.score > 1 ? t("jerseys") : t("jersey")}`;
      case "collection_diversity":
        return `${entry.score} ${entry.score > 1 ? t("clubs") : t("club")}`;
      case "league_diversity":
        return `${entry.score} ${entry.score > 1 ? t("leagues") : t("league")}`;
      case "vintage_specialist":
        return `${entry.score} ${t("vintage")}`;
      default:
        return entry.score;
    }
  };

  const sup = entry.isSupporter ?? false;
  // Décembre : la ligne Premium passe en Noël (bleu nuit, sucre d'orge) à la place du carbone.
  const inChristmasSeason = useChristmasSeason();
  const xmas = sup && inChristmasSeason;

  const href = isCurrentUser
    ? localizedPath(locale, `/collection`)
    : entry.isAnonymous
      ? localizedPath(locale, `/users/${entry.userId}/collection`)
      : entry.username
        ? localizedPath(locale, `/u/${entry.username}/collection`)
        : localizedPath(locale, `/users/${entry.userId}/collection`);

  // Compte privé : collection réservée aux abonnés, la carte ne mène nulle part.
  const isLocked = (entry.isPrivate ?? false) && !isCurrentUser;

  const card = (
    <Card
      className={cn(
        "transition-all overflow-hidden",
        !isLocked && "hover:shadow-md cursor-pointer",
        isCurrentUser && "ring-2 ring-primary",
        getPodiumBorderClass(entry.rank),
        sup && (xmas ? "cos-row-xmas" : "cos-row-carbon")
      )}
    >
      <CardContent className="py-1 px-1.5 sm:py-0.5 sm:px-3">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <div className="flex flex-col items-center gap-1 w-[50px] sm:w-[60px] flex-shrink-0">
            {entry.rank <= 3 ? (
              <>
                {getRankIcon(entry.rank)}
                <Badge
                  variant="outline"
                  className={`${getRankBadgeColor(
                    entry.rank,
                    sup
                  )} text-[10px] sm:text-xs px-1.5 sm:px-2`}
                >
                  #{entry.rank}
                </Badge>
              </>
            ) : (
              <div
                className={cn(
                  "text-xl sm:text-2xl font-bold",
                  sup ? "cos-name-gold" : "text-muted-foreground"
                )}
              >
                #{entry.rank}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
            <div className="relative flex-shrink-0">
              <UserAvatar
                src={entry.avatarUrl || undefined}
                name={entry.name}
                size="sm"
                frame={entry.avatarFrame}
                frameClassName={xmas ? "cos-ring-candy" : undefined}
                isSupporter={sup}
                className="w-9 h-9 sm:w-10 sm:h-10"
              />
              {xmas && <SantaHat className="-left-2.5 -top-2 w-7 -rotate-[16deg]" />}
            </div>
            <div
              className={`flex-1 min-w-0 h-[44px] flex flex-col ${
                entry.favoriteClub ? "justify-center" : "justify-center"
              }`}
            >
              <div className="flex items-center gap-1.5 leading-tight">
                <p
                  className={cn(
                    "font-semibold text-sm sm:text-base truncate",
                    sup && "cos-name-gold"
                  )}
                >
                  {entry.username ?? t("defaultUsername")}
                </p>
                {sup && <SupporterBadge size="sm" iconOnly className="flex-shrink-0" />}
                {isCurrentUser && (
                  <span className="text-[10px] sm:text-xs text-primary flex-shrink-0 font-medium">
                    {t("currentUser")}
                  </span>
                )}
              </div>

              {entry.favoriteClub && (
                <div className="flex items-center gap-1 h-[18px]">
                  <Heart className="w-3 h-3 text-red-500 flex-shrink-0" />
                  <p
                    className={cn(
                      "text-xs truncate",
                      sup ? "text-[#EDE7D6]/65" : "text-muted-foreground"
                    )}
                  >
                    {entry.favoriteClub.name}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end flex-shrink-0">
            <div
              className={cn(
                "text-sm sm:text-lg font-bold whitespace-nowrap",
                xmas ? "cos-xmas-score" : sup ? "cos-gold-bright" : getScoreColorClass(entry.rank)
              )}
            >
              {getScoreLabel()}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (isLocked) return card;

  return (
    <Tooltip>
    <TooltipTrigger asChild>
    <Link href={href} className="block">
      {card}
    </Link>
    </TooltipTrigger>
    <TooltipContent>Voir la collection</TooltipContent>
    </Tooltip>
  );
}
