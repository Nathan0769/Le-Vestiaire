import type { RecapProfileKey } from "@/types/recap";
import { MIN_GROUP_SIZE } from "./config";
import type { RecapInternal } from "./types";

const MIN_FLATTERING_PERCENT = 50;

/**
 * Part des AUTRES membres qui ont ajouté strictement moins de maillots.
 * `additions` (nombre d'ajouts -> membres) est figé et contient déjà ce membre.
 */
export function beatsPercent(added: number, additions: RecapInternal["additions"]): number | null {
  let members = 0;
  let beaten = 0;
  for (const [count, n] of Object.entries(additions)) {
    members += n;
    if (Number(count) < added) beaten += n;
  }
  const others = members - 1;
  if (others <= 0) return null;
  const percent = Math.floor((100 * beaten) / others);
  return percent >= MIN_FLATTERING_PERCENT ? Math.min(percent, 100) : null;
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
