"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trophy, Globe2, Shield, ListChecks, Check } from "lucide-react";
import { Link, useRouter } from "@/i18n/routing";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchClubs } from "@/hooks/useSearchClubs";
import { GoalApiError, useCreateGoal, type CreateGoalInput } from "@/hooks/useGoals";
import type { GoalCard } from "@/types/goals";

export interface FavoriteClub {
  id: string;
  name: string;
  logoUrl: string | null;
}

/** Suivre un prédéfini ou créer un objectif libre. Refus GOAL_FREE_LIMIT : offre Supporter, jamais pendant la navigation. */
export function FollowGoalDialog({
  open,
  onClose,
  followed,
  favoriteClub,
}: {
  open: boolean;
  onClose: () => void;
  followed: GoalCard[];
  favoriteClub: FavoriteClub | null;
}) {
  const t = useTranslations("Goals.follow");
  const tTitles = useTranslations("Goals.titles");
  const tErr = useTranslations("Goals.errors");
  const router = useRouter();
  const create = useCreateGoal();
  const [clubQuery, setClubQuery] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [supporterOffer, setSupporterOffer] = useState(false);
  const { clubs } = useSearchClubs(clubQuery);

  const has = (kind: GoalCard["kind"], clubId?: string) =>
    followed.some((g) => g.kind === kind && (clubId === undefined || g.club?.id === clubId));

  const follow = (input: CreateGoalInput) => {
    create.mutate(input, {
      onSuccess: ({ id }) => {
        onClose();
        router.push(`/collection/goals/${id}`);
      },
      onError: (e) => {
        const code = e instanceof GoalApiError ? e.code : null;
        if (code === "GOAL_FREE_LIMIT") return setSupporterOffer(true);
        if (code === "GOAL_ALREADY_FOLLOWED" || code === "GOAL_LIMIT_REACHED") return toast.error(tErr(code));
        toast.error(e instanceof GoalApiError && e.status === 400 ? tErr("invalid") : tErr("generic"));
      },
    });
  };

  const clubButton = (club: FavoriteClub, hint?: string) => {
    const done = has("CLUB_SINCE_2000", club.id);
    return (
      <button
        key={club.id}
        type="button"
        disabled={done || create.isPending}
        onClick={() => follow({ kind: "CLUB_SINCE_2000", clubId: club.id })}
        className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent disabled:cursor-default disabled:opacity-60"
      >
        {club.logoUrl ? (
          <Image src={club.logoUrl} alt="" width={24} height={24} unoptimized className="h-6 w-6 object-contain" />
        ) : (
          <Shield className="h-5 w-5" />
        )}
        <span className="min-w-0 flex-1 truncate">{tTitles("CLUB_SINCE_2000", { club: club.name })}</span>
        {done ? <Check className="h-4 w-4 text-primary" /> : hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </button>
    );
  };

  const predefined = (kind: "CHAMPIONS_BIG5" | "FIFA_NATIONS", Icon: typeof Trophy, text: string) => (
    <div className="flex items-start gap-3 rounded-lg border border-border p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{tTitles(kind)}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <Button size="sm" className="cursor-pointer" disabled={has(kind) || create.isPending} onClick={() => follow({ kind })}>
        {has(kind) ? t("followed") : t("submit")}
      </Button>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setSupporterOffer(false);
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{supporterOffer ? t("supporterTitle") : t("title")}</DialogTitle>
        </DialogHeader>
        {supporterOffer ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t("supporterText")}</p>
            <Button asChild className="w-full cursor-pointer">
              <Link href="/soutien">{t("supporterCta")}</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {predefined("CHAMPIONS_BIG5", Trophy, t("championsText"))}
            {predefined("FIFA_NATIONS", Globe2, t("fifaText"))}

            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Shield className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium">{t("clubTitle")}</p>
                  <p className="text-sm text-muted-foreground">{t("clubText")}</p>
                </div>
              </div>
              {favoriteClub && clubButton(favoriteClub, t("favorite"))}
              <Input value={clubQuery} placeholder={t("clubSearch")} onChange={(e) => setClubQuery(e.target.value)} />
              {clubs.length > 0 && (
                <div className="max-h-48 overflow-y-auto">
                  {clubs.filter((c) => c.id !== favoriteClub?.id).slice(0, 8).map((c) => clubButton({ id: c.id, name: c.name, logoUrl: c.logoUrl }))}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <ListChecks className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium">{t("customTitle")}</p>
                  <p className="text-sm text-muted-foreground">{t("customText")}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Input value={customTitle} maxLength={60} placeholder={t("customName")} onChange={(e) => setCustomTitle(e.target.value)} />
                <Button
                  className="cursor-pointer"
                  disabled={customTitle.trim().length === 0 || create.isPending}
                  onClick={() => follow({ kind: "CUSTOM", title: customTitle.trim() })}
                >
                  {t("create")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
