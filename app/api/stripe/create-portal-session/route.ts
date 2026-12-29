import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { getStripe } from "@/lib/stripe";
import prisma from "@/lib/prisma";
import { localeFromBody } from "@/lib/request-locale";
import { SITE_URL, localizedPath } from "@/lib/site-url";
import {
  strictRateLimit,
  getRateLimitIdentifier,
  checkRateLimit,
} from "@/lib/rate-limit";

// Site d'où part la requête (local, preview, prod) pour que Stripe y revienne ;
// adresse de prod si la variable manque.
function siteOrigin(): string {
  return process.env.NEXT_PUBLIC_BASE_URL || SITE_URL;
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const identifier = await getRateLimitIdentifier(user.id);
    const rateLimitResult = await checkRateLimit(strictRateLimit, identifier);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    // Retour du portail dans la langue de la page ; corps absent = français.
    const locale = localeFromBody(await request.json().catch(() => null));

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { stripeCustomerId: true },
    });

    if (!dbUser?.stripeCustomerId) {
      return NextResponse.json(
        { error: "Aucun abonnement trouvé" },
        { status: 400 }
      );
    }

    const session = await getStripe().billingPortal.sessions.create({
      customer: dbUser.stripeCustomerId,
      return_url: `${siteOrigin()}${localizedPath(locale, "/settings")}`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[Stripe Portal Error]", {
      error: error instanceof Error ? error.message : error,
    });
    return NextResponse.json(
      { error: "Erreur lors de l'ouverture du portail" },
      { status: 500 }
    );
  }
}
