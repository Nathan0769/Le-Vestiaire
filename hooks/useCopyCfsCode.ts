"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CFS_SALE } from "@/lib/cfs-sale";

/**
 * Copie le code de la promo CFS. À appeler avant d'ouvrir CFS : le navigateur
 * refuse la copie une fois que la page n'a plus le focus.
 */
export function useCopyCfsCode(): () => void {
  const t = useTranslations("CfsSale");
  return useCallback(() => {
    // Copie refusée ou indisponible : le lien s'ouvre quand même, le code reste lisible.
    navigator.clipboard?.writeText(CFS_SALE.promoCode).then(
      () => toast.success(t("copied", { code: CFS_SALE.promoCode })),
      () => {}
    );
  }, [t]);
}
