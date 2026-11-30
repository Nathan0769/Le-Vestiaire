import type { ValuationContext } from "@/lib/market-value/collection-valuation";
import { DEFAULT_CURRENCY, isSupportedCurrency, type RatesToEur } from "@/lib/currency";
import type { RecapData, RecapKind } from "@/types/recap";
import { beatsPercent, profileOneIn } from "./compare";
import {
  clubTour,
  distinctJerseys,
  eraSpan,
  parisMonth,
  topClub,
  topMonth,
  topPlayer,
  topWish,
} from "./highlights";
import { assignProfile } from "./profile";
import { RECAP_DATA_VERSION, recapDataSchema } from "./schema";
import { buildScreens } from "./screens";
import type { RecapInternal, RecapItem, RecapMember } from "./types";
import { valueRecap } from "./value";
import { SEASON_END, isInSeason } from "./window";

const MAX_COUNT_JERSEYS = 7;

/**
 * Maillots d'un récap. SEASON : la collection au 31 décembre, jamais un ajout de
 * 2027. LOCKER (« Ton vestiaire ») : toute la collection.
 */
export function recapScope(items: RecapItem[]): { kind: RecapKind; items: RecapItem[] } {
  return items.some((i) => isInSeason(i.createdAt))
    ? { kind: "SEASON", items: items.filter((i) => i.createdAt < SEASON_END) }
    : { kind: "LOCKER", items };
}

/** Devise et taux figés avec le récap : le montant affiché ne bouge plus. */
function freezeMoney(currency: string | null, rates: RatesToEur): RecapData["money"] {
  const rate = currency ? rates[currency] : undefined;
  if (isSupportedCurrency(currency) && rate && rate > 0) return { currency, rateToEur: rate };
  return { currency: DEFAULT_CURRENCY, rateToEur: 1 };
}

/**
 * Récap complet d'un membre, montants en EUR. Pur : `internal` est la référence
 * figée au 31 décembre, jamais modifiée. Null sans maillot.
 */
export function computeRecap(
  member: RecapMember,
  internal: RecapInternal,
  ctx: ValuationContext
): { data: RecapData; jerseyCount: number } | null {
  const { kind, items } = recapScope(member.items);
  if (items.length === 0) return null;

  const newestFirst = [...items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const added = newestFirst.filter((i) => isInSeason(i.createdAt));
  const value = valueRecap(items, ctx);
  const profile = assignProfile(newestFirst);
  const newest = newestFirst[0];

  const screens = buildScreens({
    kind,
    total: items.length,
    added: added.length,
    introJersey: value.gems[0] ?? newest.jersey,
    countJerseys: distinctJerseys(kind === "SEASON" ? added : newestFirst, MAX_COUNT_JERSEYS),
    beatsPercent: kind === "SEASON" ? beatsPercent(added.length, internal.additions) : null,
    club: topClub(items, member.favoriteClubId),
    era: eraSpan(items),
    gems: value.gems,
    quizSeed: member.userId,
    value: { total: value.total, valuedCount: value.valuedCount },
    profile: profile && { ...profile, oneIn: profileOneIn(profile.key, internal) },
    player: topPlayer(items),
    // Collection d'aujourd'hui : une envie reçue en janvier n'en est plus une.
    wish: topWish(member.wishes, member.items),
    month: topMonth(added),
    tour: clubTour(items),
    singleAddedMonth: parisMonth(newest.createdAt),
  });

  const data = recapDataSchema.parse({
    version: RECAP_DATA_VERSION,
    kind,
    money: freezeMoney(member.currency, ctx.rates),
    screens,
  });
  return { data, jerseyCount: items.length };
}
