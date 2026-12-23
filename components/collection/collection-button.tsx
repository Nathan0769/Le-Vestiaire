"use client";

import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { goalsKeys } from "@/hooks/useGoals";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  AddToCollectionModal,
  type AddToCollectionJersey,
} from "./modal-add-collection";
import type { AddToCollectionData, CollectionResponse } from "@/types/collection";
import { useTranslations } from "next-intl";
import { AuthGateModal } from "@/components/auth/auth-gate-modal";
import { usePendingIntent } from "@/hooks/usePendingIntent";
import { buildReturnTo } from "@/lib/auth-gate";
import { trackEvent } from "@/lib/analytics";
import { handleNewAchievements } from "@/lib/achievements/handle-response";
import { shouldAskAcquisition } from "@/lib/acquisition-choices";
import { AcquisitionPromptDialog, type AcquisitionPromptItem } from "./acquisition-prompt-dialog";

interface CollectionButtonProps {
  jerseyId: string;
  jersey: AddToCollectionJersey;
  clubId: string;
  leagueId: string;
  initialIsInCollection?: boolean;
}

export function CollectionButton({
  jerseyId,
  jersey,
  clubId,
  leagueId,
  initialIsInCollection = false,
}: CollectionButtonProps) {
  const t = useTranslations("Collection.button");
  const tRoot = useTranslations();
  const [count, setCount] = useState(initialIsInCollection ? 1 : 0);
  const [isLoading, setIsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [askAcquisition, setAskAcquisition] = useState<AcquisitionPromptItem | null>(null);
  const { user } = useAuth();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  usePendingIntent({
    intent: "add_collection",
    jerseyId,
    onTrigger: () => setShowModal(true),
  });

  useEffect(() => {
    const fetchCollectionState = async () => {
      if (!user) return;

      try {
        const res = await fetch(`/api/jerseys/${jerseyId}/collection`, {
          method: "GET",
          cache: "no-store",
        });
        if (res.ok) {
          const data: CollectionResponse = await res.json();
          setCount(data.count ?? (data.isInCollection ? 1 : 0));
        }
      } catch (err) {
        console.error("Erreur de synchro collection:", err);
      }
    };

    fetchCollectionState();
  }, [jerseyId, user]);

  const handleAddToCollection = async (data: AddToCollectionData) => {
    if (!user) return;

    setIsLoading(true);
    try {
      const response = await fetch(`/api/jerseys/${jerseyId}/collection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        // Un maillot ajouté peut remplir une case d'objectif.
        queryClient.invalidateQueries({ queryKey: goalsKeys.all });
        setCount((prev) => prev + 1);
        setShowModal(false);
        if (result.userJersey && shouldAskAcquisition(result.userJersey)) {
          setAskAcquisition(result.userJersey);
        }
        handleNewAchievements(result, tRoot);

        const isFirst = result.isFirst === true;
        trackEvent({
          name: "jersey_added_to_collection",
          params: { jersey_id: jerseyId, club_id: clubId, league_id: leagueId, is_first: isFirst },
        });
        if (isFirst && user) {
          const createdAtRaw = user.createdAt;
          const createdAt = createdAtRaw
            ? new Date(createdAtRaw).getTime()
            : Date.now();
          trackEvent({
            name: "first_jersey_added",
            params: {
              jersey_id: jerseyId,
              club_id: clubId,
              time_since_signup_ms: Math.max(0, Date.now() - createdAt),
            },
          });
        }

        if (result.removedFromWishlist) {
          toast.custom(
            (id) => (
              <div className="flex items-center justify-between gap-4 bg-background border rounded-lg px-4 py-3 shadow-lg w-full">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <p className="text-sm font-medium text-foreground">{t("toast.added")}</p>
                  <p className="text-sm text-muted-foreground">{t("toast.wishlistRemoved")}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 cursor-pointer"
                  onClick={async () => {
                    toast.dismiss(id);
                    await fetch(`/api/jerseys/${jerseyId}/wishlist`, { method: "POST" });
                  }}
                >
                  {t("toast.wishlistRemovedUndo")}
                </Button>
              </div>
            ),
            { duration: 9000 }
          );
        } else {
          toast.success(t("toast.added"));
        }
      } else {
        toast.error(result.error || t("toast.error"));
      }
    } catch (error) {
      console.error("Erreur lors de l'ajout à la collection:", error);
      toast.error(t("toast.connectionError"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleButtonClick = () => {
    if (!user) {
      setShowAuthGate(true);
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      <Button
        className="flex-1 h-11 font-medium shadow-sm hover:shadow-md transition-shadow cursor-pointer"
        onClick={handleButtonClick}
        disabled={isLoading}
        variant={count > 0 ? "secondary" : "default"}
      >
        {isLoading ? (
          <div className="flex items-center gap-2">
            <div className="animate-spin w-4 h-4 border-2 border-current border-t-transparent rounded-full" />
            <span>{t("loading")}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span>{t("addToCollection")}</span>
            {count > 0 && (
              <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold rounded-full bg-primary text-primary-foreground">
                {count}
              </span>
            )}
          </div>
        )}
      </Button>

      <AddToCollectionModal
        open={showModal}
        onOpenChange={setShowModal}
        onSubmit={handleAddToCollection}
        isLoading={isLoading}
        jersey={jersey}
      />

      <AcquisitionPromptDialog
        key={askAcquisition?.id ?? "none"}
        item={askAcquisition}
        jerseyName={jersey.name}
        onClose={() => setAskAcquisition(null)}
      />

      <AuthGateModal
        open={showAuthGate}
        onOpenChange={setShowAuthGate}
        intent="add_collection"
        jersey={{ id: jerseyId, name: jersey.name, imageUrl: jersey.imageUrl }}
        returnTo={buildReturnTo(pathname, "add_collection")}
      />
    </>
  );
}
