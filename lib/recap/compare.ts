import type { RecapProfileKey } from "@/types/recap";
import { MIN_GROUP_SIZE } from "./config";
import type { RecapInternal } from "./types";

/** Au-delà du top 50 %, le chiffre n'est plus flatteur : il n'est pas montré. */
const MAX_FLATTERING_TOP = 50;

/**
 * « Top X % » : part des membres qui ont ajouté au moins autant de maillots, lui compris
 * (choix de Nathan, 02/12/2026 : « top 1 % » plutôt que « plus que 99 % »). Arrondi au supérieur,
 * jamais 0. `additions` (nombre d'ajouts -> membres) est figé et contient déjà ce membre.
 */
export function topPercent(added: number, additions: RecapInternal["additions"]): number | null {
  let members = 0;
  let atLeast = 0;
  for (const [count, n] of Object.entries(additions)) {
    members += n;
    if (Number(count) >= added) atLeast += n;
  }
  if (members <= 1 || atLeast === 0) return null;
  const percent = Math.max(1, Math.ceil((100 * atLeast) / members));
  return percent <= MAX_FLATTERING_TOP ? percent : null;
}

/** Histogramme « nombre d'ajouts -> membres » de `topPercent`. Un membre sans ajout n'y est pas. */
export function additionsHistogram(perMember: number[]): RecapInternal["additions"] {
  const additions: RecapInternal["additions"] = {};
  for (const added of perMember) {
    if (added > 0) additions[added] = (additions[added] ?? 0) + 1;
  }
  return additions;
}

/** « 1 sur X comme moi », null sous 5 membres. */
export function profileOneIn(
  key: RecapProfileKey,
  internal: Pick<RecapInternal, "profiledMembers" | "profiles">
): number | null {
  const members = internal.profiles[key] ?? 0;
  if (members < MIN_GROUP_SIZE) return null;
  const oneIn = Math.round(internal.profiledMembers / members);
  return oneIn >= 2 ? oneIn : null;
}
