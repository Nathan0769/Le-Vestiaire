/**
 * Saison de Noël : le mois de décembre, heure de Paris. Seule source pour la
 * déco de décembre (neige, bonnet, bannières et ligne Premium de Noël).
 * Spec : docs/specs/2026-12-10-touche-noel.md.
 */
const parisMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Paris",
  month: "numeric",
});

export function isChristmasSeason(date: Date): boolean {
  return parisMonth.format(date) === "12";
}

/** Saison au moment de l'appel, pour le rendu serveur d'une page dynamique. */
export function isChristmasSeasonNow(): boolean {
  return isChristmasSeason(new Date());
}
