import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";
import { locales, defaultLocale } from "./locales";

export const routing = defineRouting({
  locales,
  defaultLocale,
  // Une seule adresse par page française : /jerseys, jamais /fr/jerseys.
  localePrefix: "as-needed",
  // Accept-Language n'est jamais lu : Googlebot (souvent en en-US) doit
  // recevoir la page FR, pas une redirection vers /en. Seul le cookie
  // NEXT_LOCALE renvoie, provisoirement, vers une autre langue (middleware.ts).
  localeDetection: false,
  // Les hreflang viennent du HTML seulement (lib/site-url.ts).
  alternateLinks: false,
});

export type { Locale } from "./locales";

const navigation = createNavigation(routing);

// Chemins toujours sans langue : ces helpers ajoutent le préfixe de la langue
// affichée (aucun pour le français). Leur passer `localizedPath(...)` ou
// `/${locale}/...` donnerait /en/en/...
export const { Link, usePathname, useRouter, getPathname } = navigation;
// Type explicite : sans lui, TypeScript ne voit pas que l'appel ne revient
// jamais et ne rétrécit plus `if (!user) redirect(...)`.
export const redirect: typeof navigation.redirect = navigation.redirect;
export const permanentRedirect: typeof navigation.permanentRedirect = navigation.permanentRedirect;
