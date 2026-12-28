import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import {
  cookieLocalePath,
  localeCookieToSet,
  unprefixedDefaultLocalePath,
} from "./lib/default-locale-redirect";

// Crawlers voraces sans valeur (IA training + espions SEO). Bloques en 403
// pour couper l'egress. Ne PAS ajouter facebookexternalhit (apercus de liens)
// ni les moteurs de recherche (googlebot, bingbot, etc. = SEO).
const BLOCKED_BOTS = /meta-externalagent|ahrefsbot|semrushbot/i;

const intlMiddleware = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (BLOCKED_BOTS.test(ua)) {
    return new NextResponse(null, { status: 403 });
  }
  // next-intl redirigerait /fr/x en 307 : on veut une 301 (définitive).
  const unprefixed = unprefixedDefaultLocalePath(
    request.nextUrl.pathname,
    request.nextUrl.search
  );
  if (unprefixed !== null) {
    return NextResponse.redirect(new URL(unprefixed, request.url), 301);
  }
  // Provisoire, jusqu'à la migration des liens vers Link/redirect/useRouter de
  // @/i18n/routing (docs/plans/2026-12-27-liens-navigation-next-intl.md) :
  // beaucoup de liens internes s'écrivent sans langue (href="/jerseys"). Un
  // visiteur qui a choisi l'anglais (cookie NEXT_LOCALE=en, posé ci-dessous sur
  // chaque page /en/... et par le sélecteur de langue) est donc renvoyé vers
  // /en/... en 307. Cookie seulement, jamais Accept-Language : Googlebot n'a
  // pas de cookie et reçoit toujours la page française en 200.
  const cookieTarget = cookieLocalePath(
    request.nextUrl.pathname,
    request.nextUrl.search,
    request.cookies.get("NEXT_LOCALE")?.value
  );
  if (cookieTarget !== null) {
    const response = NextResponse.redirect(new URL(cookieTarget, request.url), 307);
    // La réponse dépend du cookie : aucun cache partagé (CDN Vercel) ne doit
    // la resservir à un visiteur sans cookie.
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  }
  const response = intlMiddleware(request);
  const cookieLocale = localeCookieToSet(
    request.nextUrl.pathname,
    request.cookies.get("NEXT_LOCALE")?.value
  );
  if (cookieLocale !== null) {
    response.cookies.set("NEXT_LOCALE", cookieLocale, { path: "/", sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Match all pathnames except for
  // - api routes
  // - _next (Next.js internals)
  // - static files
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
