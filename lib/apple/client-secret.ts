import jwt from "jsonwebtoken";

/**
 * Client secret Apple (JWT ES256) pour les endpoints token/revoke de Sign in
 * with Apple. Nécessite une clé "Sign in with Apple" (.p8) — distincte de la
 * clé APNs. En flux natif, le client_id = bundle id de l'app ; sur le site,
 * c'est le Services ID (docs/specs/2026-12-09-apple-sign-in-web.md).
 *
 * Env : APPLE_SIGNIN_KEY_ID, APPLE_SIGNIN_TEAM_ID, APPLE_SIGNIN_P8,
 * APPLE_SIGNIN_CLIENT_ID (défaut fr.levestiaire.app),
 * APPLE_SIGNIN_WEB_CLIENT_ID (défaut fr.levestiaire.web).
 */
const KEY_ID = process.env.APPLE_SIGNIN_KEY_ID;
const TEAM_ID = process.env.APPLE_SIGNIN_TEAM_ID;
const P8 = process.env.APPLE_SIGNIN_P8?.replace(/\\n/g, "\n");

export const APPLE_CLIENT_ID =
  process.env.APPLE_SIGNIN_CLIENT_ID ?? "fr.levestiaire.app";

export const APPLE_WEB_CLIENT_ID =
  process.env.APPLE_SIGNIN_WEB_CLIENT_ID ?? "fr.levestiaire.web";

// Plafond Apple : 6 mois. Le flux web garde le secret le temps de vie d'une
// instance serveur, bien plus court que 150 jours.
export const APPLE_WEB_SECRET_TTL = 150 * 24 * 60 * 60;

export function appleSignInConfigured(): boolean {
  return Boolean(KEY_ID && TEAM_ID && P8);
}

export function appleClientSecret(
  clientId: string = APPLE_CLIENT_ID,
  ttlSeconds = 300 // court : usage immédiat (token/revoke)
): string {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: TEAM_ID,
      iat: now,
      exp: now + ttlSeconds,
      aud: "https://appleid.apple.com",
      sub: clientId,
    },
    P8 as string,
    { algorithm: "ES256", keyid: KEY_ID }
  );
}

/**
 * Secret du flux web, signé au chargement de lib/auth.ts. Une clé absente ou
 * mal formée ne doit pas casser toute l'auth (Google, email) : seul le bouton
 * Apple du site échoue alors.
 */
export function appleWebClientSecretOrEmpty(): string {
  if (!appleSignInConfigured()) return "";
  try {
    return appleClientSecret(APPLE_WEB_CLIENT_ID, APPLE_WEB_SECRET_TTL);
  } catch (error) {
    console.error("Secret Sign in with Apple (web) impossible à signer:", error);
    return "";
  }
}
