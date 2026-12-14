import prisma from "@/lib/prisma";
import { toEur, type RatesToEur } from "@/lib/currency";
import type { ValuationContext } from "./collection-valuation";
import { typicalPurchasePrice } from "./typical-price";

/**
 * Cotes et prix d'achat typiques des maillots donnés, pour `valueItem` et
 * `collectionHistory`. Prix typique = médiane des prix payés convertis en EUR,
 * prix invraisemblables écartés (`typicalPurchasePrice`, 2026-12-07 ; avant,
 * une moyenne qu'un seul faux à 10 € faisait chuter). Cadeaux, box mystère,
 * rééditions et match worn exclus : leur prix ne dit rien du maillot.
 */
export async function loadValuationContext(
  jerseyIds: string[],
  rates: RatesToEur,
  db: Pick<typeof prisma, "jerseyMarketValue" | "userJersey"> = prisma
): Promise<ValuationContext> {
  const [marketRows, priceRows] = await Promise.all([
    db.jerseyMarketValue.findMany({
      where: { jerseyId: { in: jerseyIds } },
      select: { jerseyId: true, baseValue: true, confidence: true, lowValue: true, highValue: true, sourceCounts: true },
    }),
    db.userJersey.findMany({
      where: {
        jerseyId: { in: jerseyIds },
        isGift: false,
        isFromMysteryBox: false,
        purchasePrice: { gt: 0 },
        version: { notIn: ["REISSUE", "MATCH_WORN"] },
      },
      select: { jerseyId: true, purchasePrice: true, purchaseCurrency: true },
    }),
  ]);

  const pricesByJersey = new Map<string, number[]>();
  for (const r of priceRows) {
    const eur = toEur(Number(r.purchasePrice), r.purchaseCurrency, rates);
    if (eur === null) continue;
    const list = pricesByJersey.get(r.jerseyId) ?? [];
    list.push(eur);
    pricesByJersey.set(r.jerseyId, list);
  }
  const siteAverageBuy = new Map<string, number>();
  for (const [id, prices] of pricesByJersey) {
    const typical = typicalPurchasePrice(prices);
    if (typical !== null) siteAverageBuy.set(id, typical);
  }

  return {
    marketBase: new Map(marketRows.map((m) => [m.jerseyId, m.baseValue])),
    marketConfidence: new Map(marketRows.map((m) => [m.jerseyId, m.confidence])),
    siteAverageBuy,
    rates,
    marketRange: new Map(
      marketRows
        .filter((m) => m.lowValue != null && m.highValue != null)
        .map((m) => [m.jerseyId, { low: m.lowValue!, high: m.highValue! }])
    ),
    marketSources: new Map(
      marketRows
        .filter((m) => m.sourceCounts && typeof m.sourceCounts === "object" && !Array.isArray(m.sourceCounts))
        .map((m) => [m.jerseyId, m.sourceCounts as Record<string, number>])
    ),
  };
}
