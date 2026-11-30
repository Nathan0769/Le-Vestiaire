import { isNationalTeamLeague } from "@/lib/patches/confederation-by-league";
import type { RecapProfileKey } from "@/types/recap";
import {
  MIN_TOTAL_FOR_PORTRAIT,
  NEWCOMER_FROM_YEAR,
  NOSTALGIC_BEFORE_YEAR,
  PROFILE_RARITY,
  PROFILE_THRESHOLDS,
} from "./config";
import { distinctJerseys, seasonStartYear } from "./highlights";
import type { RecapItem, RecapJersey } from "./types";

type RuledProfile = keyof typeof PROFILE_THRESHOLDS;

const MAX_PROFILE_JERSEYS = 9;
const REGULAR_TYPES = new Set(["HOME", "AWAY", "THIRD", "FOURTH", "GOALKEEPER"]);
const PRO_VERSIONS = new Set(["AUTHENTIC", "STOCK_PRO", "PLAYER_ISSUE", "MATCH_WORN"]);

const yearOf = (item: RecapItem) => seasonStartYear(item.jersey.season);

/** Exemplaires qui comptent pour un profil, hors profils calculés sur l'ensemble. */
const MATCHERS: Record<
  Exclude<RuledProfile, "curator" | "loyal" | "globetrotter">,
  (item: RecapItem) => boolean
> = {
  keeper: (i) => i.jersey.type === "GOALKEEPER",
  special: (i) => !REGULAR_TYPES.has(i.jersey.type),
  daredevil: (i) => i.isFromMysteryBox,
  autograph: (i) => i.isSigned,
  away: (i) => i.jersey.type === "AWAY",
  pro: (i) => PRO_VERSIONS.has(i.version),
  newcomer: (i) => (yearOf(i) ?? 0) >= NEWCOMER_FROM_YEAR,
  gifted: (i) => i.isGift,
  national: (i) => isNationalTeamLeague(i.leagueId),
  third: (i) => i.jersey.type === "THIRD" || i.jersey.type === "FOURTH",
  nostalgic: (i) => (yearOf(i) ?? Infinity) < NOSTALGIC_BEFORE_YEAR,
  printer: (i) => !!i.playerName?.trim() || i.playerNumber !== null,
};

function biggestClub(items: RecapItem[]): RecapItem[] {
  const clubs = new Map<string, RecapItem[]>();
  for (const item of items) clubs.set(item.clubId, [...(clubs.get(item.clubId) ?? []), item]);
  return [...clubs.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

function onePerLeague(items: RecapItem[]): RecapItem[] {
  return [...new Map(items.map((item) => [item.leagueId, item])).values()];
}

function matchingItems(key: RuledProfile, items: RecapItem[]): RecapItem[] {
  if (key === "curator") return items;
  if (key === "loyal") return biggestClub(items);
  if (key === "globetrotter") return onePerLeague(items);
  return items.filter(MATCHERS[key]);
}

function isMatched(key: RuledProfile, items: RecapItem[]): boolean {
  const { min, percent } = PROFILE_THRESHOLDS[key];
  const usesSeasons = key === "newcomer" || key === "nostalgic";
  const base = usesSeasons ? items.filter((i) => yearOf(i) !== null).length : items.length;
  const count = matchingItems(key, items).length;
  // Comparaison en entiers : 0,15 × 20 peut dépasser 3 en nombre flottant.
  return count >= min && count * 100 >= percent * base;
}

/** Tous les profils remplis, du plus rare au plus courant. */
export function matchedProfiles(items: RecapItem[]): RuledProfile[] {
  return PROFILE_RARITY.filter((key) => isMatched(key, items));
}

/** Profil le plus rare, avec les maillots qui le valent. Null sous 3 maillots. */
export function assignProfile(
  items: RecapItem[]
): { key: RecapProfileKey; jerseys: RecapJersey[] } | null {
  if (items.length < MIN_TOTAL_FOR_PORTRAIT) return null;
  const [key] = matchedProfiles(items);
  if (!key) return { key: "allrounder", jerseys: distinctJerseys(items, MAX_PROFILE_JERSEYS) };
  return { key, jerseys: distinctJerseys(matchingItems(key, items), MAX_PROFILE_JERSEYS) };
}
