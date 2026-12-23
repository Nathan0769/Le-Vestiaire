"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useUserCurrency } from "@/hooks/useUserCurrency";
import { COLLECTION_ITEM_LIMITS } from "@/lib/collection-item-rules";
import { CurrencySelect } from "./jersey-modal/forms/currency-select";
import {
  CHOICES_WITHOUT_PRICE,
  acquisitionChoices,
  type AcquisitionChoice,
} from "@/lib/acquisition-choices";

/** Maillot qui vient d'être ajouté, tel que renvoyé par POST /api/jerseys/[id]/collection. */
export type AcquisitionPromptItem = {
  id: string;
  version?: string | null;
  purchasePrice?: number | string | null;
  purchaseCurrency?: string | null;
};

interface AcquisitionPromptDialogProps {
  item: AcquisitionPromptItem | null;
  jerseyName: string;
  onClose: () => void;
}

/**
 * « Comment l'as-tu eu ? » juste après l'ajout (spec docs/specs/2026-12-22-achete-chez.md).
 * N'ouvrir que si `shouldAskAcquisition` : on ne redemande jamais une réponse connue.
 */
export function AcquisitionPromptDialog({ item, jerseyName, onClose }: AcquisitionPromptDialogProps) {
  const t = useTranslations("Collection.acquisitionPrompt");
  const tView = useTranslations("Collection.modal.view");
  const { suggested } = useUserCurrency();
  const [choice, setChoice] = useState<AcquisitionChoice | null>(null);
  const [price, setPrice] = useState<string>(item?.purchasePrice != null ? String(item.purchasePrice) : "");
  const [currency, setCurrency] = useState<string | null>(item?.purchaseCurrency ?? null);
  const [detail, setDetail] = useState("");
  const [saving, setSaving] = useState(false);

  const worn = item?.version === "MATCH_WORN";
  const choices = acquisitionChoices(item?.version);
  const showPrice = choice === null || !CHOICES_WITHOUT_PRICE.includes(choice);
  const label = (c: AcquisitionChoice) =>
    t.has(`choices.${c}`) ? t(`choices.${c}`) : tView(`purchaseSources.${c}`);

  const save = async () => {
    if (!item || !choice) return;
    setSaving(true);
    try {
      const parsed = price.trim() === "" ? null : parseFloat(price.replace(",", "."));
      const res = await fetch(`/api/user-jerseys/${item.id}/acquisition`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          choice,
          purchasePrice: showPrice && parsed !== null && !isNaN(parsed) ? parsed : null,
          purchaseCurrency: currency ?? suggested,
          purchaseSourceDetail: choice === "OTHER" ? detail : undefined,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      toast.success(t("saved"));
      onClose();
    } catch {
      toast.error(t("error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-[520px] gap-5 outline-none"
        // Focus sur la fenêtre, pas sur la première case : son contour la faisait passer pour choisie.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <DialogHeader className="gap-1.5 text-left">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-amber-700 dark:text-amber-400">
            <Check className="size-3.5" strokeWidth={2.4} aria-hidden />
            {t("added")}
          </p>
          <p className="text-[15px] font-semibold">{jerseyName}</p>
          <DialogTitle className="pt-2 text-xl">{t("title")}</DialogTitle>
          <DialogDescription>{worn ? t("hintWorn") : t("hint")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={t("title")}>
          {choices.map((c) => {
            const on = choice === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setChoice(on ? null : c)}
                className={cn(
                  "flex h-[46px] cursor-pointer items-center justify-center rounded-[10px] border px-2.5 text-center text-sm font-medium leading-tight transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-muted text-foreground hover:bg-muted/70"
                )}
              >
                {label(c)}
              </button>
            );
          })}
        </div>

        {choice === "OTHER" && (
          <div className="space-y-1.5">
            <Label htmlFor="acquisition-detail">{tView("purchaseSourceDetail")}</Label>
            <Input
              id="acquisition-detail"
              value={detail}
              maxLength={COLLECTION_ITEM_LIMITS.purchaseSourceDetailMax}
              placeholder={tView("purchaseSourceDetailPlaceholder")}
              onChange={(e) => setDetail(e.target.value)}
            />
          </div>
        )}

        {showPrice && (
          <div className="space-y-1.5 sm:w-64">
            <Label htmlFor="acquisition-price">{t("price")}</Label>
            <div className="flex gap-2">
              <Input
                id="acquisition-price"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0"
                className="min-w-0 flex-1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <CurrencySelect
                value={currency ?? suggested}
                ariaLabel={tView("purchaseCurrency")}
                className="w-[5.5rem] shrink-0"
                onChange={setCurrency}
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="cursor-pointer" onClick={onClose}>
            {t("later")}
          </Button>
          <Button type="button" className="cursor-pointer" disabled={!choice || saving} onClick={save}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
