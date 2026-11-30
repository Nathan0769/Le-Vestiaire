import { valueItem, type ValuationContext, type ValuedItem } from "@/lib/market-value/collection-valuation";
import { MAX_GEMS } from "./config";
import type { RecapItem, RecapJersey } from "./types";

/**
 * Valeur et pépites. Tout passe par `valueItem`, comme la page Valeur : une
 * réédition ou un maillot porté en match n'a jamais la cote de l'original.
 */

const RELIABLE = new Set(["medium", "high"]);

export function toValuedItem(item: RecapItem): ValuedItem {
  return { ...item, jerseyId: item.jersey.jerseyId };
}

/**
 * Total en EUR et maillots éligibles, le mieux coté d'abord. Les montants des
 * pépites ne sortent pas d'ici : seul leur ordre est gardé.
 */
export function valueRecap(
  items: RecapItem[],
  ctx: ValuationContext
): { total: number; valuedCount: number; gems: RecapJersey[] } {
  let total = 0;
  let valuedCount = 0;
  const best = new Map<string, { item: RecapItem; value: number }>();

  // Du plus ancien au plus récent : à valeur égale, l'ajout le plus ancien reste devant.
  for (const item of [...items].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const { value, source, confidence, valueNote } = valueItem(toValuedItem(item), ctx);
    if (value === null) continue;
    total += value;
    valuedCount += 1;

    const isEligible = source === "market" && !valueNote && RELIABLE.has(confidence ?? "");
    const current = best.get(item.jersey.jerseyId);
    if (isEligible && (!current || value > current.value)) {
      best.set(item.jersey.jerseyId, { item, value });
    }
  }

  return {
    total: Math.round(total * 100) / 100,
    valuedCount,
    gems: [...best.values()]
      .sort((a, b) => b.value - a.value || a.item.createdAt.getTime() - b.item.createdAt.getTime())
      .slice(0, MAX_GEMS)
      .map(({ item }) => item.jersey),
  };
}
