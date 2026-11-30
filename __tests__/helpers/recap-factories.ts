import type { RecapItem, RecapJersey } from "@/lib/recap/types";

let sequence = 0;

export function makeJersey(overrides: Partial<RecapJersey> = {}): RecapJersey {
  const jerseyId = overrides.jerseyId ?? `jersey-${++sequence}`;
  return {
    jerseyId,
    name: `Maillot ${jerseyId}`,
    clubName: "Olympique Lyonnais",
    season: "2020-21",
    type: "HOME",
    imageUrl: `https://test.r2.dev/${jerseyId}.jpg`,
    cutoutUrl: null,
    ...overrides,
  };
}

/** Exemplaire neutre : ne remplit aucun profil à lui seul, sauf « Fidèle » (même club). */
export function makeItem(
  overrides: Partial<Omit<RecapItem, "jersey">> & { jersey?: Partial<RecapJersey> } = {}
): RecapItem {
  const { jersey, ...rest } = overrides;
  return {
    id: `item-${++sequence}`,
    createdAt: new Date("2026-06-15T12:00:00Z"),
    clubId: "lyon",
    clubColor: "#1B458F",
    leagueId: "ligue-1",
    condition: "GOOD",
    version: "REPLICA",
    hasLongSleeves: false,
    isSigned: false,
    hasAuthCertificate: false,
    playerName: null,
    playerNumber: null,
    isGift: false,
    isFromMysteryBox: false,
    purchasePrice: null,
    purchaseCurrency: "EUR",
    ...rest,
    jersey: makeJersey(jersey),
  };
}

/** `n` exemplaires neutres, chacun d'un club différent du même championnat. */
export function makeNeutral(n: number): RecapItem[] {
  return Array.from({ length: n }, () => makeItem({ clubId: `club-${++sequence}` }));
}
