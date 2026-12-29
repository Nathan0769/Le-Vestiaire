"use client";

import { useState } from "react";
import { Link } from "@/i18n/routing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserAvatar } from "@/components/profiles/user-avatar";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { fr, enUS, es, it, de, nl, pt } from "date-fns/locale";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tag, Trophy } from "lucide-react";
import type { NotificationItem as NotificationItemT } from "@/types/notifications";

const DATE_LOCALES: Record<string, typeof fr> = {
  fr, en: enUS, es, it, de, nl, pt,
};

interface Props {
  notification: NotificationItemT;
  onClick?: () => void;
}

export function NotificationItem({ notification, onClick }: Props) {
  const t = useTranslations("Notifications");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [decided, setDecided] = useState<"accepted" | "rejected" | null>(null);

  const accept = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/follow-requests/${id}/accept`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("accept error");
    },
    onSuccess: () => {
      setDecided("accepted");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["notifications-unread-count"],
      });
    },
  });

  const reject = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/follow-requests/${id}/reject`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("reject error");
    },
    onSuccess: () => {
      setDecided("rejected");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["notifications-unread-count"],
      });
    },
  });

  const isFollowRequest = notification.type === "FOLLOW_REQUEST_RECEIVED";
  // Alerte du cron wishlist-promos : pas d'acteur, mène à la wishlist (comme l'iOS).
  const isWishlistPromo = notification.type === "WISHLIST_PROMO";
  // Succès débloqué : pas d'acteur, badge + titre, mène aux succès (comme l'iOS).
  const isAchievement = notification.type === "ACHIEVEMENT_UNLOCKED";
  const isSystem = isWishlistPromo || isAchievement;
  const actor = notification.actor;

  const label = isFollowRequest
    ? t("types.FOLLOW_REQUEST_RECEIVED")
    : isAchievement && notification.achievementTitle
    ? t("achievementUnlocked", { title: notification.achievementTitle })
    : t(`types.${notification.type}` as never);

  const href = isWishlistPromo
    ? "/wishlist"
    : isAchievement
    ? "/achievements"
    : notification.postId
    ? notification.type === "POST_COMMENTED" ||
      notification.type === "COMMENT_REPLIED"
      ? `/feed?post=${notification.postId}&comments=1`
      : `/feed?post=${notification.postId}`
    : actor
    ? `/u/${actor.username}`
    : "/notifications";

  const timeAgo = formatDistanceToNow(new Date(notification.createdAt), {
    addSuffix: true,
    locale: DATE_LOCALES[locale] ?? fr,
  });

  const content = (
    <>
      {isWishlistPromo ? (
        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
          <Tag className="w-4 h-4" aria-hidden />
        </div>
      ) : isAchievement ? (
        notification.badgeImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={notification.badgeImageUrl} alt="" className="w-8 h-8 object-contain flex-shrink-0" />
        ) : (
          <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Trophy className="w-4 h-4" aria-hidden />
          </div>
        )
      ) : actor ? (
        <UserAvatar
          src={actor.avatarUrl ?? undefined}
          name={actor.name}
          size="sm"
          frame={actor.avatarFrame}
          isSupporter={actor.isSupporter}
        />
      ) : (
        <div className="w-8 h-8 rounded-full bg-muted flex-shrink-0" />
      )}
      <div className="flex-1 min-w-0 text-sm">
        {isSystem ? (
          <p className="line-clamp-2 font-medium">{label}</p>
        ) : (
          <p className="truncate">
            <span className={cn("font-medium", actor?.isSupporter && "cos-name-gold")}>
              {actor?.name ?? t("someone")}
            </span>{" "}
            <span className="text-muted-foreground">{label}</span>
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-0.5">{timeAgo}</p>
      </div>
      {!notification.readAt && !isFollowRequest && (
        <span className="w-2 h-2 rounded-full bg-primary mt-2 flex-shrink-0" />
      )}
    </>
  );

  if (isFollowRequest && notification.followRequestId) {
    return (
      <div className="flex items-start gap-3 p-3 bg-primary/5">
        {content}
        <div className="flex flex-col gap-1 flex-shrink-0">
          {decided === "accepted" ? (
            <span className="text-xs text-muted-foreground px-2">
              {t("accepted")}
            </span>
          ) : decided === "rejected" ? (
            <span className="text-xs text-muted-foreground px-2">
              {t("rejected")}
            </span>
          ) : (
            <>
              <Button
                size="sm"
                onClick={() => accept.mutate(notification.followRequestId!)}
                disabled={accept.isPending || reject.isPending}
                className="cursor-pointer h-7 px-3 text-xs"
              >
                {t("accept")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => reject.mutate(notification.followRequestId!)}
                disabled={accept.isPending || reject.isPending}
                className="cursor-pointer h-7 px-3 text-xs"
              >
                {t("reject")}
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <Link
      href={href}
      onClick={onClick}
      className={`flex items-start gap-3 p-3 hover:bg-muted/50 transition-colors cursor-pointer ${
        notification.readAt ? "" : "bg-primary/5"
      }`}
    >
      {content}
    </Link>
  );
}
