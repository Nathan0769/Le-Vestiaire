/**
 * Dates du récap « Ta saison 2026 ». Spec : docs/specs/2026-11-30-recap-saison-2026.md.
 * Minuit à Paris (UTC+1 à toutes ces dates). Début inclus, fin exclue.
 */
export const RECAP_YEAR = 2026 as const;
export const SEASON_START = new Date("2025-12-31T23:00:00Z");
export const SEASON_END = new Date("2026-12-31T23:00:00Z");
export const RECAP_OPENS_AT = new Date("2027-01-03T23:00:00Z");
export const RECAP_CLOSES_AT = new Date("2027-01-31T23:00:00Z");

export type RecapPhase = "BEFORE" | "OPEN" | "CLOSED";

/** Maillot ajouté en 2026. `purchaseDate` n'est pas utilisée : rarement remplie. */
export function isInSeason(createdAt: Date): boolean {
  return createdAt >= SEASON_START && createdAt < SEASON_END;
}

export function recapPhase(now: Date): RecapPhase {
  if (now < RECAP_OPENS_AT) return "BEFORE";
  return now < RECAP_CLOSES_AT ? "OPEN" : "CLOSED";
}

/** Aperçu avant l'ouverture seulement : la phase reste `BEFORE`. */
export function isRecapVisible(now: Date, canPreview: boolean): boolean {
  const phase = recapPhase(now);
  return phase === "OPEN" || (phase === "BEFORE" && canPreview);
}

/**
 * Admins, et comptes de `RECAP_PREVIEW_USER_IDS` (ids séparés par des virgules),
 * dont le compte de test d'Apple : l'app est soumise avant l'ouverture.
 */
export function canPreviewRecap(
  user: { id: string; role?: string | null },
  previewUserIds: string | undefined
): boolean {
  if (user.role === "admin" || user.role === "superadmin") return true;
  const ids = (previewUserIds ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  return ids.includes(user.id);
}

/**
 * Teaser du site avant l'ouverture, pour tous les membres. La date suffit : aucune table
 * du récap n'est lue. `add` : les ajouts comptent encore. `wait` : du 1er au 3 janvier,
 * ils ne comptent plus, le texte n'invite donc plus à ajouter.
 */
export function recapTeaser(now: Date = new Date()): "add" | "wait" | null {
  if (recapPhase(now) !== "BEFORE") return null;
  return now < SEASON_END ? "add" : "wait";
}
