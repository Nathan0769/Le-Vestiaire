import type { z } from "zod";
import type { ValuedItem } from "@/lib/market-value/collection-valuation";
import type { recapInternalSchema, recapJerseySchema, recapPublicSummarySchema } from "./schema";

export type RecapJersey = z.infer<typeof recapJerseySchema>;

/** Référence figée au 31 décembre (`YearRecapSummary.internal`), jamais renvoyée. */
export type RecapInternal = z.infer<typeof recapInternalSchema>;

/** Page « Les maillots de 2026 » (`YearRecapSummary.publicData`). */
export type RecapPublicSummary = z.infer<typeof recapPublicSummarySchema>;

/** Exemplaire d'une collection, prêt pour le calcul (aucun accès à la base). */
export interface RecapItem
  extends Omit<ValuedItem, "jerseyId" | "purchasePrice" | "isSigned" | "hasAuthCertificate" | "playerName" | "playerNumber"> {
  id: string;
  createdAt: Date;
  jersey: RecapJersey;
  clubId: string;
  clubColor: string;
  leagueId: string;
  isSigned: boolean;
  hasAuthCertificate: boolean;
  playerName: string | null;
  playerNumber: number | null;
  isGift: boolean;
  isFromMysteryBox: boolean;
  purchasePrice: number | null;
}

export interface RecapWish {
  priority: number;
  createdAt: Date;
  jersey: RecapJersey;
}

export interface RecapMember {
  userId: string;
  currency: string | null;
  favoriteClubId: string | null;
  items: RecapItem[];
  wishes: RecapWish[];
}
