"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Lock, Pencil, Plus } from "lucide-react";
import { Link, useRouter } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { GoalProgress } from "@/components/goals/goal-progress";
import { GoalGrid } from "@/components/goals/goal-grid";
import { EmptySlotDialog } from "@/components/goals/empty-slot-dialog";
import { CustomSlotEditor } from "@/components/goals/custom-slot-editor";
import { GoalApiError, useDeleteGoal, useUpdateGoal } from "@/hooks/useGoals";
import type { GoalDetail, GoalSlot } from "@/types/goals";

/** Détail d'un objectif. `owner` : réglages et cases modifiables ; sinon lecture seule (profil public). */
export function GoalDetailView({ goal, owner }: { goal: GoalDetail; owner: boolean }) {
  const t = useTranslations("Goals.detail");
  const tCard = useTranslations("Goals.card");
  const tErr = useTranslations("Goals.errors");
  const router = useRouter();
  const update = useUpdateGoal(goal.id);
  const unfollow = useDeleteGoal(goal.id);
  const [picked, setPicked] = useState<GoalSlot | null>(null);
  const [editing, setEditing] = useState<GoalSlot | "new" | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [confirm, setConfirm] = useState(false);

  const editable = owner && !goal.readOnly;
  const isCustom = goal.kind === "CUSTOM";
  const comingSoon = goal.slots.filter((s) => s.state === "comingSoon").length;
  const fail = (e: unknown) =>
    toast.error(e instanceof GoalApiError && e.code === "GOAL_READ_ONLY" ? tErr("GOAL_READ_ONLY") : e instanceof GoalApiError && e.status === 400 ? tErr("invalid") : tErr("generic"));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {renaming ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              update.mutate({ title: title.trim() }, { onSuccess: () => setRenaming(false), onError: fail });
            }}
          >
            <Input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} autoFocus />
            <Button type="submit" className="cursor-pointer" disabled={title.trim().length === 0 || update.isPending}>
              {t("rename")}
            </Button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{goal.title}</h1>
            {editable && isCustom && (
              <button type="button" aria-label={t("rename")} onClick={() => setRenaming(true)} className="cursor-pointer text-muted-foreground hover:text-primary">
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <GoalProgress filled={goal.filled} total={goal.total} className="max-w-md" />
        {comingSoon > 0 && <p className="text-xs text-muted-foreground">{tCard("comingSoon", { count: comingSoon })}</p>}
      </div>

      {owner && goal.readOnly && isCustom && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm">
            <Lock className="h-4 w-4 shrink-0" />
            {t("readOnly")}
          </p>
          <Button asChild variant="outline" className="cursor-pointer">
            <Link href="/soutien">{t("becomeSupporter")}</Link>
          </Button>
        </div>
      )}

      {owner && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <Switch
              id="goal-public"
              checked={goal.isPublic}
              disabled={!editable || update.isPending}
              onCheckedChange={(isPublic) => update.mutate({ isPublic }, { onError: fail })}
            />
            <Label htmlFor="goal-public">{t("public")}</Label>
          </div>
          <Button variant="ghost" className="cursor-pointer text-destructive" onClick={() => setConfirm(true)}>
            {t("unfollow")}
          </Button>
        </div>
      )}

      {isCustom && goal.slots.length === 0 && editable && <p className="text-sm text-muted-foreground">{t("noSlot")}</p>}

      <GoalGrid
        goal={goal}
        onPickEmpty={owner ? setPicked : undefined}
        onEdit={editable && isCustom ? (s) => setEditing(s) : undefined}
        trailing={
          editable && isCustom ? (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-primary/40 text-primary hover:bg-primary/5"
            >
              <Plus className="h-5 w-5" />
              <span className="px-1 text-center text-xs">{t("addSlot")}</span>
            </button>
          ) : null
        }
      />

      <EmptySlotDialog slot={picked} onClose={() => setPicked(null)} />
      {editing !== null && (
        <CustomSlotEditor goalId={goal.id} slot={editing === "new" ? null : editing} slots={goal.slots} open onClose={() => setEditing(null)} />
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("unfollow")}</AlertDialogTitle>
            <AlertDialogDescription>{t("unfollowConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer"
              onClick={() => unfollow.mutate(undefined, { onSuccess: () => router.push("/collection/goals"), onError: fail })}
            >
              {t("unfollow")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
