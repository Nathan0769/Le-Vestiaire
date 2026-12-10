import { MEMBER_MIN_PLAUSIBLE_RATIO } from "./config";

/**
 * Prix d'achat typique d'un maillot sur le site (valeur de repli sans cote) :
 * médiane des prix payés, après avoir écarté ceux sous MEMBER_MIN_PLAUSIBLE_RATIO
 * de la médiane brute. Une moyenne s'effondrait sur un seul faux à 10 €.
 */
export function typicalPurchasePrice(pricesEur: number[]): number | null {
  const positive = pricesEur.filter((p) => p > 0);
  if (positive.length === 0) return null;
  const raw = median(positive);
  return median(positive.filter((p) => p >= raw * MEMBER_MIN_PLAUSIBLE_RATIO));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
