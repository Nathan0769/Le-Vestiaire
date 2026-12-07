import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/get-current-user";
import prisma from "@/lib/prisma";
import { checkRateLimit, getRateLimitIdentifier, standardRateLimit } from "@/lib/rate-limit";
import { NO_STORE, recapError } from "@/lib/recap/errors";
import { toRecapResponse } from "@/lib/recap/response";
import { getOwnShare } from "@/lib/recap/share";
import { getRecap } from "@/lib/recap/store";
import { canPreviewRecap, recapPhase } from "@/lib/recap/window";
import { reportError } from "@/lib/report-error";
import { getRequestLocale } from "@/lib/request-locale";
import { isSupporter } from "@/lib/subscription";

export const dynamic = "force-dynamic";

/** Récap du membre connecté (contrat iOS `recap`). 200 dans les trois phases. */
export async function GET(request: Request) {
  try {
    const sessionUser = await getCurrentUser();
    if (!sessionUser) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    const identifier = await getRateLimitIdentifier(sessionUser.id);
    if (!(await checkRateLimit(standardRateLimit, identifier)).success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { id: true, username: true, plan: true, role: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const now = new Date();
    const canPreview = canPreviewRecap(user, process.env.RECAP_PREVIEW_USER_IDS);
    const result = await getRecap({ userId: user.id, now, canPreview });
    if (result.status === "NOT_READY") return recapError("RECAP_NOT_READY");

    const isReady = result.status === "READY";
    const response = toRecapResponse({
      now,
      locale: getRequestLocale(request),
      username: user.username,
      isSupporter: isSupporter(user),
      data: isReady ? result.data : null,
      // Récap fermé : le lien reste visible pour pouvoir être retiré. Avant
      // l'ouverture, aucun lien ne peut exister : la base n'est pas lue.
      share: isReady
        ? result.share
        : recapPhase(now) === "CLOSED"
          ? await getOwnShare(user.id)
          : null,
    });
    return NextResponse.json(response, { headers: NO_STORE });
  } catch (error) {
    await reportError("recap.get", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
