"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { jerseyHref } from "@/components/goals/goal-slot-cell";
import type { GoalSlot } from "@/types/goals";

/**
 * Case vide : le maillot proposé, son bouton wishlist et le lien vers sa fiche (offres
 * « Où acheter »). Un seul bouton wishlist monté à la fois : pas une requête par case.
 */
export function EmptySlotDialog({ slot, onClose }: { slot: GoalSlot | null; onClose: () => void }) {
  const t = useTranslations("Goals.slot");
  const j = slot?.suggestedJersey ?? null;
  return (
    <Dialog open={slot !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {slot?.label}
            {slot?.season && slot.season !== slot.label ? ` ${slot.season}` : ""}
          </DialogTitle>
        </DialogHeader>
        {j ? (
          <div className="space-y-4">
            <Link href={jerseyHref(j)} className="relative block aspect-[4/5] cursor-pointer overflow-hidden rounded-md bg-muted">
              {j.imageUrl && <Image src={j.imageUrl} alt={j.name} fill unoptimized className="object-contain p-3" />}
            </Link>
            <p className="text-sm font-medium">{j.name}</p>
            <div className="flex flex-col gap-2">
              <WishlistButton
                jerseyId={j.jerseyId}
                initialIsInWishlist={false}
                jersey={{ name: j.name, imageUrl: j.imageUrl ?? "" }}
                clubId={j.clubId}
                leagueId={j.leagueId ?? ""}
              />
              <Button asChild variant="outline" className="cursor-pointer">
                <Link href={jerseyHref(j)}>{t("seeJersey")}</Link>
              </Button>
            </div>
          </div>
        ) : (
          slot?.club && (
            <Button asChild className="cursor-pointer">
              <Link href={`/jerseys/${slot.club.leagueId}/clubs/${slot.club.id}`}>{t("seeClub")}</Link>
            </Button>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
