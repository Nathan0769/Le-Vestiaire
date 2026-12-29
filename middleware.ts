import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { unprefixedDefaultLocalePath } from "./lib/default-locale-redirect";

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
  // La langue vient seulement de l'adresse : ni cookie ni Accept-Language
  // (liens internes par @/i18n/routing, docs/specs/2026-12-27-adresse-unique-fr.md).
  return intlMiddleware(request);
}

export const config = {
  // Match all pathnames except for
  // - api routes
  // - _next (Next.js internals)
  // - static files
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
