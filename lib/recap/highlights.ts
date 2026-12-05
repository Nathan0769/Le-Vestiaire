import { normalizeSearchText } from "@/lib/search-text";
import type { RecapItem, RecapJersey, RecapWish } from "./types";

/** Temps forts d'une collection. Fonctions pures : aucun seuil d'affichage ici (voir `screens.ts`). */

const NIGHT_BLUE = "#0A1428";
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_CLUB_JERSEYS = 3;

const byNewest = (a: { createdAt: Date }, b: { createdAt: Date }) =>
  b.createdAt.getTime() - a.createdAt.getTime();

const isCut = (j: RecapJersey) => j.cutoutUrl !== null;

/**
 * Maillots différents, les détourés d'abord, chaque groupe dans l'ordre reçu. Un maillot sans
 * détourage n'est jamais montré (choix de Nathan, 02/12/2026) : il ne sert que de dernier choix.
 */
export function distinctJerseys(items: RecapItem[], max: number): RecapJersey[] {
  const seen = new Map<string, RecapJersey>();
  for (const { jersey } of items) if (!seen.has(jersey.jerseyId)) seen.set(jersey.jerseyId, jersey);
  const all = [...seen.values()];
  return [...all.filter(isCut), ...all.filter((j) => !isCut(j))].slice(0, max);
}

/** Maillot de l'intro : la première pépite détourée, sinon le plus récent détouré, sinon comme avant. */
export function introJersey(gems: RecapJersey[], newestFirst: RecapJersey[]): RecapJersey {
  return gems.find(isCut) ?? newestFirst.find(isCut) ?? gems[0] ?? newestFirst[0];
}

/** Année de début : « 2025-26 », « 2025-2026 », « 2025/26 » ou « 2026 ». Null si illisible. */
export function seasonStartYear(season: string): number | null {
  const match = /^(\d{4})(?:[-/](?:\d{2}|\d{4}))?$/.exec(season.trim());
  return match ? Number(match[1]) : null;
}

/** Exemplaires datés. Une réédition est exclue : elle porte la saison de l'original. */
function datedItems(items: RecapItem[]): { year: number; item: RecapItem }[] {
  return items.flatMap((item) => {
    const year = item.version === "REISSUE" ? null : seasonStartYear(item.jersey.season);
    return year === null ? [] : [{ year, item }];
  });
}

export function topClub(items: RecapItem[], favoriteClubId: string | null) {
  const clubs = new Map<string, RecapItem[]>();
  for (const item of [...items].sort(byNewest)) {
    clubs.set(item.clubId, [...(clubs.get(item.clubId) ?? []), item]);
  }
  // Les clubs sont déjà rangés par ajout le plus récent, et le tri est stable.
  const [best] = [...clubs.values()].sort(
    (a, b) =>
      b.length - a.length ||
      Number(b[0].clubId === favoriteClubId) - Number(a[0].clubId === favoriteClubId)
  );
  if (!best) return null;

  const years = datedItems(best).map((d) => d.year);
  return {
    clubId: best[0].clubId,
    name: best[0].jersey.clubName,
    color: HEX_COLOR.test(best[0].clubColor) ? best[0].clubColor : NIGHT_BLUE,
    count: best.length,
    sharePercent: Math.round((100 * best.length) / items.length),
    firstYear: years.length > 0 ? Math.min(...years) : null,
    lastYear: years.length > 0 ? Math.max(...years) : null,
    jerseys: distinctJerseys(best, MAX_CLUB_JERSEYS),
  };
}

export function eraSpan(items: RecapItem[]) {
  const sorted = datedItems(items).sort(
    (a, b) => a.year - b.year || a.item.createdAt.getTime() - b.item.createdAt.getTime()
  );
  const oldest = sorted[0];
  const newest = sorted[sorted.length - 1];
  if (!oldest || !newest) return null;
  return {
    years: newest.year - oldest.year,
    oldest: { year: oldest.year, jersey: oldest.item.jersey },
    newest: { year: newest.year, jersey: newest.item.jersey },
  };
}

const PARIS_MONTH = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", month: "numeric" });

export function parisMonth(date: Date): number {
  return Number(PARIS_MONTH.format(date));
}

/** Mois le plus actif, null si plusieurs mois sont à égalité. */
export function topMonth(added: RecapItem[]) {
  const counts = new Map<number, number>();
  for (const { createdAt } of added) {
    const month = parisMonth(createdAt);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] === second?.[1]) return null;
  return { month: first[0], count: first[1] };
}

export function clubTour(items: RecapItem[]) {
  return {
    clubs: new Set(items.map((i) => i.clubId)).size,
    leagues: new Set(items.map((i) => i.leagueId)).size,
  };
}

/**
 * Clé de regroupement d'un nom. `normalizeSearchText` ne garde que a-z et 0-9 :
 * un nom japonais ou cyrillique donnerait une clé vide, d'où le repli.
 */
function playerKey(name: string): string | null {
  const trimmed = name.trim();
  if (!/\p{L}/u.test(trimmed)) return null;
  return normalizeSearchText(trimmed) || trimmed.toLowerCase().replace(/\s+/g, " ");
}

/** Joueur floqué au moins 2 fois. Le numéro n'est donné que s'il est le même partout. */
export function topPlayer(items: RecapItem[]) {
  const players = new Map<string, RecapItem[]>();
  for (const item of [...items].sort(byNewest)) {
    const key = item.playerName ? playerKey(item.playerName) : null;
    if (key) players.set(key, [...(players.get(key) ?? []), item]);
  }
  const [best] = [...players.values()].sort((a, b) => b.length - a.length);
  if (!best || best.length < 2) return null;

  const number = best[0].playerNumber;
  return {
    name: best[0].playerName!.trim().replace(/\s+/g, " ").toUpperCase(),
    number: best.every((i) => i.playerNumber === number) ? number : null,
    count: best.length,
  };
}

/** Coup de cœur le plus récent, sinon l'envie la plus récente. Jamais un maillot possédé. */
export function topWish(wishes: RecapWish[], items: RecapItem[]): RecapJersey | null {
  const owned = new Set(items.map((i) => i.jersey.jerseyId));
  const [best] = wishes
    .filter((w) => !owned.has(w.jersey.jerseyId))
    .sort((a, b) => b.priority - a.priority || byNewest(a, b));
  return best?.jersey ?? null;
}
