import type { GoalKind } from "@prisma/client";
import { nationDisplayName } from "@/lib/goals/nation-names";

/**
 * Cases telles qu'affichées : sélections FIFA traduites dans la langue de la page
 * et triées par ce nom (le serveur les range par nom français). Les autres
 * objectifs gardent libellés et ordre du serveur.
 */
export function sortSlotsForDisplay<T extends { key: string; label: string }>(kind: GoalKind, slots: T[], locale: string): T[] {
  if (kind !== "FIFA_NATIONS") return slots;
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return slots
    .map((s) => ({ ...s, label: nationDisplayName(s.key, locale, s.label) }))
    .sort((a, b) => collator.compare(a.label, b.label));
}
