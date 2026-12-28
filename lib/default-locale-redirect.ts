import { defaultLocale, isLocale, locales } from "@/i18n/locales";

const PREFIX = `/${defaultLocale}`;

/**
 * Destination de la 301 d'une adresse française préfixée (`/fr/x?q` → `/x?q`),
 * ou null si le chemin n'a pas le préfixe. Les liens /fr déjà envoyés
 * (e-mails, partages, app iOS) continuent ainsi de marcher.
 */
export function unprefixedDefaultLocalePath(pathname: string, search: string): string | null {
  if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) return null;
  const rest = pathname.slice(PREFIX.length) || "/";
  return `${rest}${search}`;
}

function hasLocalePrefix(pathname: string): boolean {
  return locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
}

/**
 * Destination de la 307 d'une adresse sans préfixe pour un visiteur dont le
 * cookie NEXT_LOCALE désigne une autre langue que le français, ou null (page
 * française servie). Provisoire : voir middleware.ts.
 */
export function cookieLocalePath(
  pathname: string,
  search: string,
  cookieLocale: string | undefined
): string | null {
  if (!cookieLocale || !isLocale(cookieLocale) || cookieLocale === defaultLocale) return null;
  if (hasLocalePrefix(pathname)) return null;
  return `/${cookieLocale}${pathname === "/" ? "" : pathname}${search}`;
}

/**
 * Langue à écrire dans NEXT_LOCALE pour une page préfixée (/en/...), ou null.
 * next-intl ne le pose que si la langue diffère de celle d'Accept-Language :
 * un navigateur anglais sur /en/... n'aurait sinon jamais de cookie.
 */
export function localeCookieToSet(pathname: string, cookieLocale: string | undefined): string | null {
  const locale = locales.find((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (!locale || locale === defaultLocale || locale === cookieLocale) return null;
  return locale;
}
