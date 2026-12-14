import type { RecapProfileKey } from "@/types/recap";

/** En dessous, le groupe n'est ni affiché ni publié. */
export const MIN_GROUP_SIZE = 5;

/** Classements de la page publique : masqués sous 3 lignes, 10 au plus. */
export const MIN_RANKING_LINES = 3;
export const MAX_RANKING_LINES = 10;

/** Nombre d'ajouts à partir duquel on compare et on cherche un mois record. */
export const MIN_ADDED_FOR_COMPARISON = 3;

/** Pépites gardées, et choix de la devinette. */
export const MAX_GEMS = 3;

/** Taille de collection à partir de laquelle on parle de club, de profil et de championnats. */
export const MIN_TOTAL_FOR_PORTRAIT = 3;

/**
 * Seuils des profils : `min` exemplaires et `percent` de la collection.
 * Newcomer et nostalgic : part des saisons lisibles.
 */
export const PROFILE_THRESHOLDS = {
  keeper: { min: 2, percent: 15 },
  special: { min: 2, percent: 25 },
  daredevil: { min: 2, percent: 25 },
  autograph: { min: 2, percent: 0 },
  away: { min: 3, percent: 50 },
  pro: { min: 2, percent: 30 },
  curator: { min: 50, percent: 0 },
  newcomer: { min: 1, percent: 60 },
  gifted: { min: 2, percent: 30 },
  national: { min: 2, percent: 30 },
  third: { min: 2, percent: 30 },
  nostalgic: { min: 1, percent: 30 },
  printer: { min: 1, percent: 50 },
  loyal: { min: 1, percent: 60 },
  globetrotter: { min: 4, percent: 0 },
} as const satisfies Record<Exclude<RecapProfileKey, "allrounder">, { min: number; percent: number }>;

export const NEWCOMER_FROM_YEAR = 2025;
export const NOSTALGIC_BEFORE_YEAR = 2015;

/**
 * Du plus rare au plus courant : un membre reçoit le premier profil qu'il remplit.
 * Ordre mesuré en prod le 2026-11-30 (251 membres, maximum 11 % : aucun profil ne
 * domine). Keeper et special, trop rares pour être mesurés, gardent l'ordre de la
 * spec. Constante : un calcul en janvier donne le même profil qu'au 1er janvier.
 */
export const PROFILE_RARITY = [
  "keeper", "special", "daredevil", "autograph", "away", "pro", "curator", "newcomer",
  "gifted", "national", "third", "nostalgic", "printer", "loyal", "globetrotter",
] as const satisfies readonly (keyof typeof PROFILE_THRESHOLDS)[];
