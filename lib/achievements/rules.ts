import type { JerseyType, JerseyVersion } from "@prisma/client";
import { seasonStartYear } from "@/lib/recap/highlights";

/** Règles pures des succès de collection. Spec : docs/specs/2026-12-14-nouveaux-succes.md. */

export interface SeasonItem {
  clubId: string;
  season: string;
  type: JerseyType;
  version: JerseyVersion;
}

const TRIO_TYPES: ReadonlySet<JerseyType> = new Set<JerseyType>(["HOME", "AWAY", "THIRD"]);

// Une réédition porte la saison de l'original : elle ne prouve pas qu'on a le maillot d'époque.
const isOriginal = (item: SeasonItem) => item.version !== "REISSUE";

function groupValues<T>(entries: [string, T][]): Map<string, Set<T>> {
  const groups = new Map<string, Set<T>>();
  for (const [key, value] of entries) {
    const group = groups.get(key) ?? new Set<T>();
    group.add(value);
    groups.set(key, group);
  }
  return groups;
}

/** Nombre de maillots du trio domicile, extérieur, third pour la meilleure saison d'un club. */
export function bestKitTrio(items: SeasonItem[]): number {
  const groups = groupValues(
    items
      .filter((i) => isOriginal(i) && TRIO_TYPES.has(i.type))
      .map((i): [string, JerseyType] => [`${i.clubId}|${i.season}`, i.type]),
  );
  return Math.max(0, ...[...groups.values()].map((types) => types.size));
}

/** Numéros différents de 1 à 11. */
export function countStartingNumbers(numbers: (number | null)[]): number {
  return new Set(numbers.filter((n) => n !== null && n >= 1 && n <= 11)).size;
}

/** Plus longue suite de saisons consécutives d'un même club. */
export function longestSeasonStreak(items: SeasonItem[]): number {
  const yearsByClub = groupValues(
    items.filter(isOriginal).flatMap((i): [string, number][] => {
      const year = seasonStartYear(i.season);
      return year === null ? [] : [[i.clubId, year]];
    }),
  );
  let best = 0;
  for (const years of yearsByClub.values()) {
    for (const start of years) {
      if (years.has(start - 1)) continue;
      let length = 1;
      while (years.has(start + length)) length++;
      best = Math.max(best, length);
    }
  }
  return best;
}

export function countDecades(items: SeasonItem[]): number {
  const years = items.filter(isOriginal).map((i) => seasonStartYear(i.season));
  return new Set(years.filter((y) => y !== null).map((y) => Math.floor(y / 10))).size;
}

const parisDay = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Paris",
  month: "numeric",
  day: "numeric",
});

/** Du 20 décembre au 6 janvier inclus, heure de Paris, toutes années. */
function isChristmasGiftPeriod(date: Date): boolean {
  const [month, day] = parisDay.format(date).split("/").map(Number);
  return (month === 12 && day >= 20) || (month === 1 && day <= 6);
}

/** `gifts` : maillots reçus en cadeau. La date saisie l'emporte, sinon la date d'ajout. */
export function hasChristmasGift(gifts: { purchaseDate: Date | null; createdAt: Date }[]): boolean {
  return gifts.some((g) => isChristmasGiftPeriod(g.purchaseDate ?? g.createdAt));
}
