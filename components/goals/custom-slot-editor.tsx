"use client";

import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebounce } from "@/hooks/useDebounce";
import { GoalApiError, useDeleteSlot, useSaveSlot } from "@/hooks/useGoals";
import { cn } from "@/lib/utils";
import type { GoalSlot } from "@/types/goals";

interface PickedJersey {
  id: string;
  name: string;
  imageUrl: string | null;
}

interface CollectionRow {
  id: string;
  jerseyId: string;
  jersey: { name: string; imageUrl: string | null };
}

/** Case d'un objectif libre : nom, maillot visé (catalogue) et/ou maillot de ma collection. */
export function CustomSlotEditor({
  goalId,
  slot,
  open,
  onClose,
}: {
  goalId: string;
  slot: GoalSlot | null;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Goals.slotEditor");
  const tErr = useTranslations("Goals.errors");
  const save = useSaveSlot(goalId);
  const remove = useDeleteSlot(goalId);
  const [label, setLabel] = useState(slot?.label ?? "");
  const [target, setTarget] = useState<PickedJersey | null>(
    slot?.suggestedJersey ? { id: slot.suggestedJersey.jerseyId, name: slot.suggestedJersey.name, imageUrl: slot.suggestedJersey.imageUrl } : null
  );
  const [placedId, setPlacedId] = useState<string | null>(slot?.jersey?.userJerseyId ?? null);
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300);

  const catalogue = useQuery({
    queryKey: ["goals", "jersey-search", debounced],
    enabled: open && debounced.trim().length >= 2,
    queryFn: async () => {
      const res = await fetch(`/api/jerseys?search=${encodeURIComponent(debounced.trim())}&limit=8`);
      if (!res.ok) return [];
      return ((await res.json()).jerseys ?? []) as PickedJersey[];
    },
  });
  const collection = useQuery({
    queryKey: ["goals", "my-collection"],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/collection");
      if (!res.ok) return [];
      return (await res.json()) as CollectionRow[];
    },
  });

  const fail = (e: unknown) => {
    const code = e instanceof GoalApiError ? e.code : null;
    const known = ["GOAL_SLOT_LIMIT", "GOAL_SLOT_DUPLICATE", "GOAL_READ_ONLY"] as const;
    toast.error(code && (known as readonly string[]).includes(code) ? tErr(code as (typeof known)[number]) : e instanceof GoalApiError && e.status === 400 ? tErr("invalid") : tErr("generic"));
  };

  const submit = () => {
    save.mutate(
      { slotId: slot?.slotId ?? undefined, label: label.trim(), jerseyId: target?.id ?? null, userJerseyId: placedId },
      { onSuccess: onClose, onError: fail }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{slot ? t("editTitle") : t("newTitle")}</DialogTitle>
        </DialogHeader>
        {/* min-w-0 : enfant de la grille de DialogContent ; sans lui, la rangée de vignettes élargit toute la fenêtre. */}
        <div className="min-w-0 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="slot-label">{t("label")}</Label>
            <Input id="slot-label" value={label} maxLength={40} placeholder={t("labelPlaceholder")} onChange={(e) => setLabel(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="slot-target">{t("target")}</Label>
            {target ? (
              <div className="flex items-center gap-3 rounded-md border border-border p-2">
                <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded bg-muted">
                  {target.imageUrl && <Image src={target.imageUrl} alt="" fill unoptimized className="object-contain" />}
                </div>
                <p className="min-w-0 flex-1 truncate text-sm">{target.name}</p>
                <Button type="button" variant="ghost" size="sm" className="cursor-pointer" onClick={() => setTarget(null)}>
                  {t("none")}
                </Button>
              </div>
            ) : (
              <>
                <Input id="slot-target" value={search} placeholder={t("targetPlaceholder")} onChange={(e) => setSearch(e.target.value)} />
                {(catalogue.data ?? []).length > 0 && (
                  <ul className="max-h-48 overflow-y-auto rounded-md border border-border">
                    {catalogue.data!.map((j) => (
                      <li key={j.id}>
                        <button
                          type="button"
                          className="flex w-full cursor-pointer items-center gap-3 px-2 py-1.5 text-left text-sm hover:bg-accent"
                          onClick={() => {
                            setTarget(j);
                            setSearch("");
                          }}
                        >
                          <span className="relative h-10 w-8 shrink-0 overflow-hidden rounded bg-muted">
                            {j.imageUrl && <Image src={j.imageUrl} alt="" fill unoptimized className="object-contain" />}
                          </span>
                          <span className="truncate">{j.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="space-y-2">
            <Label>{t("placed")}</Label>
            <div className="flex max-h-40 gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setPlacedId(null)}
                className={cn(
                  "flex h-16 w-14 shrink-0 cursor-pointer items-center justify-center rounded-md border text-xs",
                  placedId === null ? "border-primary text-primary" : "border-border text-muted-foreground"
                )}
              >
                {t("none")}
              </button>
              {(collection.data ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.jersey.name}
                  onClick={() => setPlacedId(item.id)}
                  className={cn(
                    "relative h-16 w-14 shrink-0 cursor-pointer overflow-hidden rounded-md border bg-muted",
                    placedId === item.id ? "border-primary ring-2 ring-primary" : "border-border"
                  )}
                >
                  {item.jersey.imageUrl && <Image src={item.jersey.imageUrl} alt={item.jersey.name} fill unoptimized className="object-contain p-1" />}
                </button>
              ))}
            </div>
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
          <Button type="button" className="cursor-pointer" disabled={label.trim().length === 0 || save.isPending} onClick={submit}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
