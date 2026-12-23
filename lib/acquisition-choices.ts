import { PURCHASE_SOURCES, type PurchaseSource } from "@/lib/collection-item-rules";

/**
 * Question « Comment l'as-tu eu ? » posée après l'ajout d'un maillot (spec
 * docs/specs/2026-12-22-achete-chez.md). Miroir iOS : AcquisitionChoices.swift,
 * mêmes cas de test.
 */

/** Cadeau et box mystère sont des cases à cocher, pas des lieux d'achat. */
export type AcquisitionChoice = PurchaseSource | "GIFT" | "MYSTERY_BOX";

/** Choix sans prix payé : on ne demande pas le prix. */
export const CHOICES_WITHOUT_PRICE: readonly AcquisitionChoice[] = ["GIFT", "MYSTERY_BOX", "TRADE"];

/** On ne demande jamais une réponse déjà connue. */
export function shouldAskAcquisition(item: {
  purchaseSource: string | null | undefined;
  isGift: boolean;
  isFromMysteryBox: boolean;
}): boolean {
  return !item.purchaseSource && !item.isGift && !item.isFromMysteryBox;
}

const BASE: readonly AcquisitionChoice[] = [
  "OFFICIAL_STORE",
  "SPORTS_RETAILER",
  "VINTED",
  "EBAY",
  "LEBONCOIN",
  "CFS",
  "LE_PARC",
  "VINTAGE_SHOP",
  "TRADE",
  "GIFT",
  "MYSTERY_BOX",
  "OTHER",
];

/**
 * 12 choix. Maillot porté : MatchWornShirt en premier, à la place du magasin de
 * sport (qui ne vend pas de portés), pour garder une grille pleine.
 */
export function acquisitionChoices(version: string | null | undefined): AcquisitionChoice[] {
  if (version !== "MATCH_WORN") return [...BASE];
  return ["MATCH_WORN_SHIRT", ...BASE.filter((c) => c !== "SPORTS_RETAILER")];
}

export type AcquisitionWrite = {
  purchaseSource?: PurchaseSource | null;
  purchaseSourceDetail?: string | null;
  purchasePrice?: number;
  isGift?: boolean;
  isFromMysteryBox?: boolean;
};

/** Ce qu'écrit un choix ; null si le choix est inconnu. */
export function acquisitionWrite(input: { choice: unknown; price?: number | null; detail?: unknown }): AcquisitionWrite | null {
  const { choice, price, detail } = input;
  if (choice === "GIFT" || choice === "MYSTERY_BOX") {
    return { isGift: choice === "GIFT", isFromMysteryBox: choice === "MYSTERY_BOX", purchaseSource: null, purchaseSourceDetail: null };
  }
  if (!(PURCHASE_SOURCES as readonly unknown[]).includes(choice)) return null;
  const source = choice as PurchaseSource;
  const clean = source === "OTHER" && typeof detail === "string" ? detail.trim() : "";
  const out: AcquisitionWrite = { purchaseSource: source, purchaseSourceDetail: clean === "" ? null : clean };
  if (!CHOICES_WITHOUT_PRICE.includes(source) && typeof price === "number" && price >= 0) out.purchasePrice = price;
  return out;
}
