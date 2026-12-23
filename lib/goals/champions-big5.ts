/**
 * Champions des 5 grands championnats, de 2000-01 à la dernière saison terminée.
 * Source de l'objectif « Champions des 5 grands » (spec docs/specs/2026-12-22-objectifs-collection.md).
 *
 * Pas lu depuis `ClubTrophy` : cette table ne couvre que 2022-23 à 2024-25 (plan gratuit d'API-Football).
 *
 * Sources, recoupées le 2026-12-23 (les deux listes concordent sur les 26 saisons) :
 * - https://en.wikipedia.org/wiki/List_of_English_football_champions
 * - https://en.wikipedia.org/wiki/List_of_Spanish_football_champions
 * - https://en.wikipedia.org/wiki/List_of_German_football_champions
 * - https://en.wikipedia.org/wiki/List_of_Italian_football_champions
 * - https://en.wikipedia.org/wiki/List_of_French_football_champions
 * - https://fr.wikipedia.org/wiki/Championnat_d%27Angleterre_de_football
 * - https://fr.wikipedia.org/wiki/Championnat_d%27Espagne_de_football
 * - https://fr.wikipedia.org/wiki/Championnat_d%27Allemagne_de_football
 * - https://fr.wikipedia.org/wiki/Championnat_d%27Italie_de_football
 * - https://fr.wikipedia.org/wiki/Championnat_de_France_de_football
 *
 * Chaque été : ajouter les 5 champions de la saison terminée et avancer `CHAMPIONS_LAST_SEASON`.
 * `clubId` = id de `Club` en base (slugs stables), vérifié par `scripts/ops/tmp/audit-champions-coverage.ts`.
 */

export const BIG5_LEAGUE_IDS = ["premier-league", "la-liga", "bundesliga", "serie-a", "ligue-1"] as const;
export type Big5LeagueId = (typeof BIG5_LEAGUE_IDS)[number];

export const CHAMPIONS_FIRST_SEASON = "2000-01";
export const CHAMPIONS_LAST_SEASON = "2025-26";

export interface ChampionEntry {
  leagueId: Big5LeagueId;
  season: string;
  clubId: string;
}

/** Titre jamais attribué : la saison n'a pas de case pour cette ligue. */
export const UNASSIGNED_TITLES: readonly { leagueId: Big5LeagueId; season: string; reason: string }[] = [
  {
    leagueId: "serie-a",
    season: "2004-05",
    reason: "Retiré à la Juventus (Calciopoli) et laissé non attribué. Le titre 2005-06 a été réattribué à l'Inter.",
  },
];

/** Saisons de l'objectif, au format du catalogue (`2000-01`). */
export function championSeasons(): string[] {
  const first = Number(CHAMPIONS_FIRST_SEASON.slice(0, 4));
  const last = Number(CHAMPIONS_LAST_SEASON.slice(0, 4));
  const out: string[] = [];
  for (let y = first; y <= last; y++) out.push(`${y}-${String(y + 1).slice(2)}`);
  return out;
}

// Une ligne par saison, dans l'ordre de BIG5_LEAGUE_IDS : Angleterre, Espagne, Allemagne, Italie, France.
const BY_SEASON: Record<string, [string, string, string, string | null, string]> = {
  "2000-01": ["manchester-united", "real-madrid", "bayern-munich", "roma", "nantes"],
  "2001-02": ["arsenal", "valence", "borussia-dortmund", "juventus", "lyon"],
  "2002-03": ["manchester-united", "real-madrid", "bayern-munich", "juventus", "lyon"],
  "2003-04": ["arsenal", "valence", "werder-breme", "ac-milan", "lyon"],
  "2004-05": ["chelsea", "barcelone", "bayern-munich", null, "lyon"],
  "2005-06": ["chelsea", "barcelone", "bayern-munich", "inter-milan", "lyon"],
  "2006-07": ["manchester-united", "real-madrid", "stuttgart", "inter-milan", "lyon"],
  "2007-08": ["manchester-united", "real-madrid", "bayern-munich", "inter-milan", "lyon"],
  "2008-09": ["manchester-united", "barcelone", "wolfsburg", "inter-milan", "bordeaux"],
  "2009-10": ["chelsea", "barcelone", "bayern-munich", "inter-milan", "marseille"],
  "2010-11": ["manchester-united", "barcelone", "borussia-dortmund", "ac-milan", "lille"],
  "2011-12": ["man-city", "real-madrid", "borussia-dortmund", "juventus", "montpellier"],
  "2012-13": ["manchester-united", "barcelone", "bayern-munich", "juventus", "psg"],
  "2013-14": ["man-city", "atletico-madrid", "bayern-munich", "juventus", "psg"],
  "2014-15": ["chelsea", "barcelone", "bayern-munich", "juventus", "psg"],
  "2015-16": ["leicester", "barcelone", "bayern-munich", "juventus", "psg"],
  "2016-17": ["chelsea", "real-madrid", "bayern-munich", "juventus", "monaco"],
  "2017-18": ["man-city", "barcelone", "bayern-munich", "juventus", "psg"],
  "2018-19": ["man-city", "barcelone", "bayern-munich", "juventus", "psg"],
  "2019-20": ["liverpool", "real-madrid", "bayern-munich", "juventus", "psg"],
  "2020-21": ["man-city", "atletico-madrid", "bayern-munich", "inter-milan", "lille"],
  "2021-22": ["man-city", "real-madrid", "bayern-munich", "ac-milan", "psg"],
  "2022-23": ["man-city", "barcelone", "bayern-munich", "naples", "psg"],
  "2023-24": ["man-city", "real-madrid", "leverkusen", "inter-milan", "psg"],
  "2024-25": ["liverpool", "barcelone", "bayern-munich", "naples", "psg"],
  "2025-26": ["arsenal", "barcelone", "bayern-munich", "inter-milan", "psg"],
};

export const CHAMPIONS_BIG5: readonly ChampionEntry[] = Object.entries(BY_SEASON).flatMap(([season, clubs]) =>
  clubs.flatMap((clubId, i) => (clubId ? [{ leagueId: BIG5_LEAGUE_IDS[i], season, clubId }] : []))
);
