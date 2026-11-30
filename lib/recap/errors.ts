import { NextResponse } from "next/server";

/**
 * Erreurs métier du récap et du bilan express. L'app traduit le code
 * (`ServerMessage.forCode`), le message français sert au web.
 */
export const RECAP_ERRORS = {
  RECAP_NOT_OPEN: { status: 403, error: "Le récap n'est pas encore ouvert" },
  RECAP_CLOSED: { status: 410, error: "Le récap est terminé" },
  RECAP_NOT_READY: { status: 503, error: "Ton récap n'est pas encore prêt" },
  RECAP_EMPTY: { status: 404, error: "Ajoute un maillot pour voir ton vestiaire" },
  RECAP_SCREEN_UNAVAILABLE: { status: 404, error: "Cet écran n'est pas disponible" },
  RECAP_SHARE_PRIVATE: { status: 403, error: "Un compte privé ne peut pas créer de lien public" },
  EXPRESS_JERSEYS_INVALID: { status: 400, error: "Sélection de maillots invalide" },
  EXPRESS_DRAFT_EXPIRED: { status: 404, error: "Cette sélection a expiré" },
} as const;

export type RecapErrorCode = keyof typeof RECAP_ERRORS;

/** Réponses personnelles : jamais gardées par un cache. */
export const NO_STORE = { "Cache-Control": "private, no-store" };

export function recapError(code: RecapErrorCode): NextResponse {
  const { status, error } = RECAP_ERRORS[code];
  return NextResponse.json({ error, code }, { status, headers: NO_STORE });
}
