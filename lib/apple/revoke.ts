import {
  appleClientSecret,
  appleSignInConfigured,
  APPLE_CLIENT_ID,
  APPLE_WEB_CLIENT_ID,
} from "./client-secret";

const TOKEN_ENDPOINT = "https://appleid.apple.com/auth/token";
const REVOKE_ENDPOINT = "https://appleid.apple.com/auth/revoke";

/**
 * Échange l'authorization code (fourni par ASAuthorization côté app) contre un
 * refresh token Apple, à stocker pour pouvoir révoquer à la suppression du compte.
 * Retourne null si non configuré ou en cas d'échec (best-effort).
 */
export async function exchangeAppleCode(code: string): Promise<string | null> {
  if (!appleSignInConfigured()) return null;
  try {
    const res = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: APPLE_CLIENT_ID,
        client_secret: appleClientSecret(),
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      refresh_token?: string;
    } | null;
    return json?.refresh_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Révoque un refresh token Apple (requis à la suppression de compte —
 * guideline 5.1.1(v) / TN3194). Retourne true si la révocation a réussi.
 * Le token stocké vient de l'app (client = bundle id) ou du site (client =
 * Services ID) selon la dernière connexion : Apple refuse un token présenté
 * sous l'autre client, d'où les deux essais.
 */
export async function revokeAppleToken(token: string): Promise<boolean> {
  if (!appleSignInConfigured()) return false;
  for (const clientId of [APPLE_CLIENT_ID, APPLE_WEB_CLIENT_ID]) {
    try {
      const res = await fetch(REVOKE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: appleClientSecret(clientId),
          token,
          token_type_hint: "refresh_token",
        }),
      });
      if (res.ok) return true;
    } catch {
      // Essai suivant
    }
  }
  return false;
}
