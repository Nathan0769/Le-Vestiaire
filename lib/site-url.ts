import { defaultLocale, isLocale, locales } from "@/i18n/locales";
import { SITE_URL } from "@/lib/site-entity";

export { SITE_URL };

/**
 * Chemin public d'une page dans une langue. Le français n'a pas de préfixe
 * (`/jerseys`), les autres langues oui (`/en/jerseys`) : `localePrefix:
 * "as-needed"`, une seule adresse par page française pour Google.
 */
export function localizedPath(locale: string, path: string): string {
  const clean = path === "" || path === "/" ? "" : path;
  if (!isLocale(locale) || locale === defaultLocale) return clean || "/";
  return `/${locale}${clean}`;
}

/** Adresse absolue (canonical, hreflang, sitemap, e-mails, partages). */
export function localizedUrl(locale: string, path: string): string {
  const p = localizedPath(locale, path);
  return p === "/" ? SITE_URL : `${SITE_URL}${p}`;
}

/** hreflang des 7 langues, x-default = version française sans préfixe. */
export function languageAlternates(path: string): Record<string, string> {
  const alternates: Record<string, string> = {};
  for (const locale of locales) alternates[locale] = localizedUrl(locale, path);
  alternates["x-default"] = localizedUrl(defaultLocale, path);
  return alternates;
}

/** `alternates` d'une page (metadata Next) : canonical de la langue affichée + hreflang. */
export function pageAlternates(locale: string, path: string) {
  return { canonical: localizedUrl(locale, path), languages: languageAlternates(path) };
}
