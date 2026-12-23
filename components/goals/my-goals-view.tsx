"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackButton } from "@/components/ui/back-button";
import { useMyGoals } from "@/hooks/useGoals";
import { GoalCard } from "@/components/goals/goal-card";
import { FollowGoalDialog, type FavoriteClub } from "@/components/goals/follow-goal-dialog";

export function MyGoalsView({ favoriteClub }: { favoriteClub: FavoriteClub | null }) {
  const t = useTranslations("Goals.page");
  const { data: goals, isLoading } = useMyGoals();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <BackButton href="/collection" />
          <Target className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </div>
        <Button className="cursor-pointer" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          {t("follow")}
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-lg" />
          ))}
        </div>
      ) : goals && goals.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => (
            <GoalCard key={g.id} goal={g} href={`/collection/goals/${g.id}`} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-16 text-center">
          <Target className="mb-4 h-10 w-10 text-muted-foreground/60" />
          <p className="font-medium">{t("emptyTitle")}</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyText")}</p>
          <Button className="mt-6 cursor-pointer" onClick={() => setOpen(true)}>
            {t("follow")}
          </Button>
        </div>
      )}

      <FollowGoalDialog open={open} onClose={() => setOpen(false)} followed={goals ?? []} favoriteClub={favoriteClub} />
    </div>
  );
}
