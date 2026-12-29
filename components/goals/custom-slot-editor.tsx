"use client";

import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, Search } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JerseyPicker, useJerseyTitle, type PickedJersey, type PickerCollectionRow } from "@/components/goals/jersey-picker";
import { GoalApiError, useDeleteSlot, useSaveSlot, type SlotInput } from "@/hooks/useGoals";
import { slotDuplicateOf } from "@/lib/goals/slot-duplicate";
import type { GoalSlot } from "@/types/goals";

function initialJersey(slot: GoalSlot | null): PickedJersey | null {
  // Maillot visé, sinon (anciennes cases) l'exemplaire lié.
  const ref = slot?.suggestedJersey ?? slot?.jersey ?? null;
  if (!ref) return null;
  return { id: ref.jerseyId, name: ref.name, imageUrl: ref.imageUrl, season: ref.season, type: ref.type, clubName: slot?.club?.name ?? null };
}

/**
 * Case d'un objectif libre : un nom et, au choix, un maillot. Un maillot de la
 * collection remplit la case (le serveur place l'exemplaire le plus récent) ;
 * un maillot du catalogue pas encore possédé la laisse à trouver.
 */
export function CustomSlotEditor({
  goalId,
  slot,
  slots,
  open,
  onClose,
}: {
  goalId: string;
  slot: GoalSlot | null;
  /** Cases déjà chargées dans la page : doublon signalé sans appel au serveur. */
  slots: GoalSlot[];
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Goals.slotEditor");
  const tErr = useTranslations("Goals.errors");
  const title = useJerseyTitle();
  const save = useSaveSlot(goalId);
  const remove = useDeleteSlot(goalId);
  const [label, setLabel] = useState(slot?.label ?? "");
  const [initial] = useState(() => initialJersey(slot));
  const [picked, setPicked] = useState<PickedJersey | null>(initial);
  const [view, setView] = useState<"form" | "picker">("form");

  const collection = useQuery({
    queryKey: ["goals", "my-collection"],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/collection");
      if (!res.ok) return [];
      return (await res.json()) as PickerCollectionRow[];
    },
  });
  const owned = collection.data ? collection.data.some((r) => r.jerseyId === picked?.id) : null;
  const duplicate = slotDuplicateOf(picked?.id ?? null, slots, slot?.slotId ?? null);

  const fail = (e: unknown) => {
    const code = e instanceof GoalApiError ? e.code : null;
    const known = ["GOAL_SLOT_LIMIT", "GOAL_SLOT_DUPLICATE", "GOAL_READ_ONLY"] as const;
    toast.error(code && (known as readonly string[]).includes(code) ? tErr(code as (typeof known)[number]) : e instanceof GoalApiError && e.status === 400 ? tErr("invalid") : tErr("generic"));
  };

  const submit = () => {
    const changed = (picked?.id ?? null) !== (initial?.id ?? null);
    // Maillot inchangé : seul le nom part, l'exemplaire lié d'une ancienne case reste.
    // Maillot changé : plus d'exemplaire précis, le serveur place le plus récent.
    const body: SlotInput = !slot?.slotId
      ? { label: label.trim(), jerseyId: picked?.id ?? null }
      : changed
        ? { label: label.trim(), jerseyId: picked?.id ?? null, userJerseyId: null }
        : { label: label.trim() };
    save.mutate({ slotId: slot?.slotId ?? undefined, ...body }, { onSuccess: onClose, onError: fail });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {view === "picker" ? (
          <>
            <DialogHeader className="flex-row items-center gap-1 space-y-0 text-left">
              <button
                type="button"
                aria-label={t("back")}
                onClick={() => setView("form")}
                className="-ml-2 flex size-8 cursor-pointer items-center justify-center rounded-md hover:bg-accent"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <DialogTitle>{t("pickerTitle")}</DialogTitle>
            </DialogHeader>
            <JerseyPicker
              collection={collection.data ?? []}
              slots={slots}
              currentSlotId={slot?.slotId ?? null}
              onPick={(j) => {
                setPicked(j);
                setView("form");
              }}
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{slot ? t("editTitle") : t("newTitle")}</DialogTitle>
            </DialogHeader>
            {/* min-w-0 : enfant de la grille de DialogContent, garde les champs à la largeur de la fenêtre. */}
            <div className="min-w-0 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="slot-label">{t("label")}</Label>
                <Input id="slot-label" value={label} maxLength={40} placeholder={t("labelPlaceholder")} onChange={(e) => setLabel(e.target.value)} />
              </div>

              <div className="space-y-2">
                <span className="text-sm leading-none font-medium">{t("jersey")}</span>
                {picked ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-2.5">
                    <div className="relative h-[60px] w-[52px] shrink-0 overflow-hidden rounded-md bg-muted">
                      {picked.imageUrl && <Image src={picked.imageUrl} alt="" fill unoptimized className="object-contain p-0.5" />}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-semibold">{title(picked.type, picked.season)}</span>
                      <span className="truncate text-[13px] text-muted-foreground">{picked.clubName ?? picked.name}</span>
                      {owned !== null && (
                        <span
                          className={
                            owned
                              ? "mt-1 self-start rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary"
                              : "mt-1 self-start rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                          }
                        >
                          {owned ? t("inCollection") : t("toFind")}
                        </span>
                      )}
                    </div>
                    {/* En 375 px les boutons passent sous le maillot, pour garder le titre sur une ligne. */}
                    <div className="flex w-full justify-end gap-2 sm:w-auto sm:shrink-0 sm:flex-col sm:items-end sm:gap-1">
                      <Button type="button" variant="outline" size="sm" className="cursor-pointer" onClick={() => setView("picker")}>
                        {t("change")}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" className="cursor-pointer text-muted-foreground" onClick={() => setPicked(null)}>
                        {t("noJersey")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView("picker")}
                    className="flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-dashed border-border px-3.5 text-[15px] text-primary hover:bg-accent"
                  >
                    <Search className="size-4" aria-hidden />
                    {t("choose")}
                  </button>
                )}
                {duplicate ? (
                  <p className="text-[13px] text-destructive" role="alert">
                    {t("duplicate", { label: duplicate.label })}
                  </p>
                ) : (
                  <p className="text-[13px] leading-snug text-muted-foreground">{t("fillHint")}</p>
                )}
              </div>
            </div>
            <DialogFooter className="gap-2 sm:justify-between">
              {slot?.slotId ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="cursor-pointer text-destructive"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(slot.slotId!, { onSuccess: onClose, onError: fail })}
                >
                  {t("delete")}
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                className="cursor-pointer"
                disabled={label.trim().length === 0 || save.isPending || duplicate !== null}
                onClick={submit}
              >
                {t("save")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
