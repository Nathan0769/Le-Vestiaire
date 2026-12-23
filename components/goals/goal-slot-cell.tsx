"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Shirt, Clock, Pencil } from "lucide-react";
import { getJerseyUrl } from "@/lib/jersey-url";
import { cn } from "@/lib/utils";
import type { GoalJersey, GoalSlot } from "@/types/goals";

export const jerseyHref = (j: GoalJersey) => getJerseyUrl(j.leagueId ?? "", j.clubId, j.slug ?? j.jerseyId);

interface GoalSlotCellProps {
  slot: GoalSlot;
  /** Case vide : ouvrir le maillot proposé (wishlist, offres). Propriétaire seulement. */
  onPickEmpty?: (slot: GoalSlot) => void;
  /** Case libre : modifier. Propriétaire d'un objectif modifiable seulement. */
  onEdit?: (slot: GoalSlot) => void;
}

/** Une case : remplie (photo, « bonne saison », « + n autres »), vide (silhouette) ou bientôt au catalogue. */
export function GoalSlotCell({ slot, onPickEmpty, onEdit }: GoalSlotCellProps) {
  const t = useTranslations("Goals.slot");
  const caption = (
    <div className="min-w-0 px-1 text-center">
      <p className="truncate text-xs font-medium" title={slot.label}>{slot.label}</p>
      {slot.season && slot.label !== slot.season && <p className="text-[11px] text-muted-foreground">{slot.season}</p>}
    </div>
  );
  const edit = onEdit && (
    <button
      type="button"
      onClick={() => onEdit(slot)}
      aria-label={t("edit")}
      className="absolute right-1 top-1 z-10 cursor-pointer rounded-md bg-background p-1 shadow-sm ring-1 ring-border hover:text-primary"
    >
      <Pencil className="h-3.5 w-3.5" />
    </button>
  );

  if (slot.state === "filled" && slot.jersey) {
    return (
      <div className="relative flex flex-col gap-1.5">
        {edit}
        <Link href={jerseyHref(slot.jersey)} className="relative block aspect-[4/5] cursor-pointer overflow-hidden rounded-md border border-border bg-muted">
          {slot.jersey.imageUrl && <Image src={slot.jersey.imageUrl} alt={slot.jersey.name} fill unoptimized className="object-contain p-1.5" />}
          {slot.badge && (
            <span className="absolute bottom-1 left-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 shadow-sm ring-1 ring-amber-300">
              {t("goodSeason")}
            </span>
          )}
          {slot.others > 0 && (
            <span className="absolute right-1 top-1 rounded bg-background px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-border">
              {t("others", { count: slot.others })}
            </span>
          )}
        </Link>
        {caption}
      </div>
    );
  }

  if (slot.state === "comingSoon") {
    return (
      <div className="relative flex flex-col gap-1.5">
        {edit}
        <div className="flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border px-1 text-center text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span className="text-[10px] leading-tight">{t("comingSoon")}</span>
        </div>
        {caption}
      </div>
    );
  }

  const pick = onPickEmpty && (slot.suggestedJersey || slot.club);
  return (
    <div className="relative flex flex-col gap-1.5">
      {edit}
      <button
        type="button"
        disabled={!pick}
        onClick={() => pick && onPickEmpty(slot)}
        className={cn(
          "flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-muted-foreground",
          pick && "cursor-pointer hover:border-primary/50 hover:text-primary"
        )}
      >
        <Shirt className="h-6 w-6 opacity-40" />
        <span className="text-[10px]">{t("toFind")}</span>
      </button>
      {caption}
    </div>
  );
}
