import { defaultLocale } from "@/i18n/locales";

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
