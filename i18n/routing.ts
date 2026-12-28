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

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
