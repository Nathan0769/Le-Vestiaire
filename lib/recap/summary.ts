import { isNationalTeamLeague } from "@/lib/patches/confederation-by-league";
import type { RecapProfileKey } from "@/types/recap";
import { additionsHistogram } from "./compare";
import { MAX_RANKING_LINES, MIN_GROUP_SIZE, MIN_RANKING_LINES } from "./config";
import { assignProfile } from "./profile";
import type { RecapInternal, RecapItem, RecapJersey, RecapMember, RecapPublicSummary } from "./types";
import { SEASON_END, isInSeason } from "./window";

/**
 * Chiffres communs figés au 31 décembre : page « Les maillots de 2026 » (`publicData`) et
 * référence des comparaisons (`internal`). Pur. Aucun maillot ni aucune note de 2027 ne compte,
 * même si le calcul tourne en janvier. Anonymat : 5 membres distincts au moins par ligne.
 */

export interface SummaryRating {
  userId: string;
  rating: number;
  createdAt: Date;
  updatedAt: Date;
  jersey: RecapJersey;
}

export interface SummaryInput {
  /** Membres comptés : ni bannis, ni admins. */
  members: RecapMember[];
  ratings: SummaryRating[];
  /** Championnat -> pays. */
  countries: Map<string, string>;
  /** Cote du maillot de référence, jamais celle d'un exemplaire. */
  marketBase: Map<string, number>;
  marketConfidence: Map<string, string>;
}

const RELIABLE = new Set(["medium", "high"]);
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Groupes d'au moins 5 membres distincts. */
function countMembers<T>(
  members: RecapMember[],
  keep: (item: RecapItem) => boolean,
  keyOf: (item: RecapItem) => string,
  valueOf: (item: RecapItem) => T
): { id: string; value: T; members: number }[] {
  const groups = new Map<string, { value: T; users: Set<string> }>();
  for (const { userId, items } of members) {
    for (const item of items.filter(keep)) {
      const group = groups.get(keyOf(item)) ?? { value: valueOf(item), users: new Set<string>() };
      groups.set(keyOf(item), group);
      group.users.add(userId);
    }
  }
  return [...groups]
    .map(([id, { value, users }]) => ({ id, value, members: users.size }))
    .filter((g) => g.members >= MIN_GROUP_SIZE);
}

/** Un classement trop court est masqué. */
function ranking<T>(lines: T[]): T[] | null {
  return lines.length < MIN_RANKING_LINES ? null : lines.slice(0, MAX_RANKING_LINES);
}

function topRated(ratings: SummaryRating[]): RecapPublicSummary["topRated"] {
  const jerseys = new Map<string, { jersey: RecapJersey; values: number[] }>();
  for (const { rating, createdAt, updatedAt, jersey } of ratings) {
    // Modifiée en 2027 : sa valeur au 31 décembre n'est plus connue.
    if (!isInSeason(createdAt) || updatedAt >= SEASON_END) continue;
    const entry = jerseys.get(jersey.jerseyId) ?? { jersey, values: [] };
    jerseys.set(jersey.jerseyId, entry);
    entry.values.push(rating);
  }
  return ranking(
    [...jerseys.values()]
      // Une seule note par membre et par maillot (contrainte unique en base).
      .filter(({ values }) => values.length >= MIN_GROUP_SIZE)
      .map(({ jersey, values }) => ({
        jersey,
        average: Math.round((10 * values.reduce((sum, v) => sum + v, 0)) / values.length) / 10,
        ratings: values.length,
      }))
      .sort((a, b) => b.average - a.average || b.ratings - a.ratings || byId(a.jersey.jerseyId, b.jersey.jerseyId))
  );
}

function internalReference(members: RecapMember[]): RecapInternal {
  const profiles: Partial<Record<RecapProfileKey, number>> = {};
  let profiledMembers = 0;
  for (const { items } of members) {
    const profile = assignProfile(items.filter((i) => i.createdAt < SEASON_END));
    if (!profile) continue;
    profiledMembers += 1;
    profiles[profile.key] = (profiles[profile.key] ?? 0) + 1;
  }
  return {
    additions: additionsHistogram(members.map(({ items }) => items.filter((i) => isInSeason(i.createdAt)).length)),
    profiledMembers,
    profiles,
  };
}

export function buildSummary(input: SummaryInput): { publicData: RecapPublicSummary; internal: RecapInternal } {
  const { members, ratings, countries, marketBase, marketConfidence } = input;
  const added = (item: RecapItem) => isInSeason(item.createdAt);
  const byMembers = (a: { id: string; members: number }, b: { id: string; members: number }) =>
    b.members - a.members || byId(a.id, b.id);

  const contributors = members.filter((m) => m.items.some(added));
  const additions = contributors.flatMap((m) => m.items.filter(added));
  const addedCountries = new Set(
    additions
      .filter((i) => !isNationalTeamLeague(i.leagueId))
      .flatMap((i) => countries.get(i.leagueId) ?? [])
  );

  const publicData: RecapPublicSummary = {
    version: 1,
    totals:
      contributors.length < MIN_GROUP_SIZE ? null : { jerseys: additions.length, countries: addedCountries.size },
    mostAdded: ranking(
      countMembers(members, added, (i) => i.jersey.jerseyId, (i) => i.jersey)
        .sort(byMembers)
        .map((g) => ({ jersey: g.value, members: g.members }))
    ),
    topRated: topRated(ratings),
    topClubs: ranking(
      countMembers(members, added, (i) => i.clubId, (i) => i.jersey.clubName)
        .sort(byMembers)
        .map((g) => ({ clubId: g.id, name: g.value, members: g.members }))
    ),
    topValues: ranking(
      // Une réédition n'a jamais la cote de l'original.
      countMembers(
        members,
        (i) => i.createdAt < SEASON_END && i.version !== "REISSUE",
        (i) => i.jersey.jerseyId,
        (i) => i.jersey
      )
        .flatMap(({ id, value }) => {
          const base = marketBase.get(id);
          const isShown = base && RELIABLE.has(marketConfidence.get(id) ?? "");
          return isShown ? [{ jersey: value, valueEur: Math.round(base) }] : [];
        })
        .sort((a, b) => b.valueEur - a.valueEur || byId(a.jersey.jerseyId, b.jersey.jerseyId))
    ),
  };
  return { publicData, internal: internalReference(members) };
}
