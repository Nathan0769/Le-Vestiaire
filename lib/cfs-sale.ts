export interface CfsSale {
  percent: number;
  /** Code à saisir chez CFS ; vide = rien n'est affiché. */
  promoCode: string;
  endsAt: Date;
}

/**
 * Promo ponctuelle sur tout le site CFS, absente des prix de leur API. Elle ne
 * change ni les prix affichés, ni les liens affiliés, ni les alertes promo :
 * seule une mention s'ajoute à côté des liens (`CfsSaleNote`).
 */
export const CFS_SALE: CfsSale = {
  percent: 20,
  promoCode: "CFSCM",
  // 9h à Paris.
  endsAt: new Date("2026-12-01T08:00:00Z"),
};

export function isCfsSaleActive(now: Date, sale: CfsSale = CFS_SALE): boolean {
  return sale.promoCode !== "" && now < sale.endsAt;
}
