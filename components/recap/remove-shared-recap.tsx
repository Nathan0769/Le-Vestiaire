"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/routing";
import { RECAP_YEAR } from "@/lib/recap/window";

/** Retrait du lien par son propriétaire, possible même après la fermeture du récap. */
export function RemoveSharedRecap() {
  const t = useTranslations("Recap");
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const remove = async () => {
    setIsPending(true);
    try {
      const response = await fetch(`/api/recap/${RECAP_YEAR}/share`, { method: "DELETE" });
      if (!response.ok) throw new Error(String(response.status));
      toast.success(t("shared.removed"));
      // La page n'existe plus : on la quitte.
      router.replace("/collection");
    } catch {
      toast.error(t("viewer.linkError"));
      setIsPending(false);
    }
  };
  return (
    <Button variant="ghost" className="h-12 cursor-pointer text-destructive hover:text-destructive" disabled={isPending} onClick={() => void remove()}>
      {t("viewer.removeLink")}
    </Button>
  );
}
