/** Première saison des objectifs « depuis 2000 ». */
export const GOAL_FIRST_YEAR = 2000;

/** Une saison de club bascule le 1er juillet (heure UTC, sans effet sur un jour près). */
function currentSeasonStartYear(today: Date): number {
  const year = today.getUTCFullYear();
  return today.getUTCMonth() >= 6 ? year : year - 1;
}

export function formatSeason(startYear: number): string {
  return `${startYear}-${String(startYear + 1).slice(2)}`;
}

/**
 * Cases de l'objectif « mon club » : une par saison (`2000-01`) jusqu'à la saison en cours,
 * ou une par année (`2000`) quand le catalogue du club compte en années (sélections, MLS, Brésil...).
 */
export function clubGoalSeasons({ yearly, today }: { yearly: boolean; today: Date }): string[] {
  const out: string[] = [];
  if (yearly) {
    for (let y = GOAL_FIRST_YEAR; y <= today.getUTCFullYear(); y++) out.push(String(y));
  } else {
    for (let y = GOAL_FIRST_YEAR; y <= currentSeasonStartYear(today); y++) out.push(formatSeason(y));
  }
  return out;
}

/** Année de début d'une saison du catalogue (`2024-25` ou `2024`). */
export function seasonStartYear(season: string): number | null {
  const m = /^(\d{4})(?:-\d{2})?$/.exec(season);
  return m ? Number(m[1]) : null;
}
