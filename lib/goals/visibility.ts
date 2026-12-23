import { canViewPrivateContent, isBlocked } from "@/lib/follow";

export type GoalAccess = "owner" | "allowed" | "blocked" | "private";

/**
 * Même règle que la collection publique : blocage réciproque d'abord, puis compte privé
 * réservé aux abonnés. Les objectifs privés (`isPublic: false`) sont filtrés ensuite par l'appelant.
 */
export async function goalAccess(viewerId: string | null, owner: { id: string; isPrivate: boolean }): Promise<GoalAccess> {
  if (viewerId === owner.id) return "owner";
  if (viewerId && (await isBlocked(viewerId, owner.id))) return "blocked";
  if (!(await canViewPrivateContent(viewerId, owner))) return "private";
  return "allowed";
}
