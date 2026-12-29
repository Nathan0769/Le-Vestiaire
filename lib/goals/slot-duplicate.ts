/**
 * Case d'objectif libre telle que la page l'a déjà chargée : de quoi voir,
 * sans appel au serveur, qu'un maillot est déjà pris par une autre case.
 * Le serveur garde sa propre garde (`GOAL_SLOT_DUPLICATE`).
 */
export interface DuplicateCheckSlot {
  slotId: string | null;
  label: string;
  /** Maillot visé. */
  suggestedJersey: { jerseyId: string } | null;
  /** Maillot affiché (exemplaire lié ou maillot visé possédé). */
  jersey: { jerseyId: string } | null;
}

/** Première autre case qui vise ou affiche déjà ce maillot, sinon null. */
export function slotDuplicateOf(
  jerseyId: string | null,
  slots: DuplicateCheckSlot[],
  currentSlotId: string | null
): { slotId: string; label: string } | null {
  if (!jerseyId) return null;
  for (const s of slots) {
    if (!s.slotId || s.slotId === currentSlotId) continue;
    if (s.suggestedJersey?.jerseyId === jerseyId || s.jersey?.jerseyId === jerseyId) {
      return { slotId: s.slotId, label: s.label };
    }
  }
  return null;
}
