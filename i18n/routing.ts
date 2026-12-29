import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";
import { locales, defaultLocale } from "./locales";

export const routing = defineRouting({
  locales,
  defaultLocale,
  // Une seule adresse par page française : /jerseys, jamais /fr/jerseys.
  localePrefix: "as-needed",
  // La langue vient seulement de l'adresse. Ni Accept-Language (Googlebot,
  // souvent en en-US, doit recevoir la page FR en 200) ni cookie : les liens
  // internes passent par Link / redirect / useRouter ci-dessous, qui gardent
  // la langue affichée.
  localeDetection: false,
  // Aucun cookie NEXT_LOCALE écrit (middleware ni sélecteur de langue) :
  // personne ne le lit plus depuis le retrait de la redirection par cookie.
  localeCookie: false,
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
