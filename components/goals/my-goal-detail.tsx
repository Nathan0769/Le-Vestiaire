"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { BackButton } from "@/components/ui/back-button";
import { useGoal } from "@/hooks/useGoals";
import { GoalDetailView } from "@/components/goals/goal-detail-view";

export function MyGoalDetail({ id }: { id: string }) {
  const t = useTranslations("Goals");
  const { data: goal, isLoading, error } = useGoal(id);
  return (
    <div className="space-y-6 p-6">
      <BackButton href="/collection/goals" />
      {isLoading ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : goal ? (
        <GoalDetailView goal={goal} owner />
      ) : (
        <p className="text-muted-foreground">{error ? t("errors.generic") : null}</p>
      )}
    </div>
  );
}
