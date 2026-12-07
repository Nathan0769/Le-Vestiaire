import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/get-current-user";
import prisma from "@/lib/prisma";
import { checkRateLimit, getRateLimitIdentifier, moderateRateLimit } from "@/lib/rate-limit";
import { NO_STORE, recapError } from "@/lib/recap/errors";
import { recapShareUrl } from "@/lib/recap/response";
import { createOrUpdateShare, revokeShare } from "@/lib/recap/share";
import { canPreviewRecap, recapPhase } from "@/lib/recap/window";
import { reportError } from "@/lib/report-error";
import { getRequestLocale } from "@/lib/request-locale";

// Les deux réglages sont obligatoires : rien n'est rendu public par défaut.
const shareSchema = z.strictObject({
  showUsername: z.boolean(),
  showPlayer: z.boolean(),
});

/** Session puis limite de requêtes : l'id du membre, ou la réponse d'erreur. */
async function authorize(): Promise<{ userId: string } | { response: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Non autorisé" }, { status: 401 }) };
  }
  const identifier = await getRateLimitIdentifier(user.id);
  if (!(await checkRateLimit(moderateRateLimit, identifier)).success) {
    return { response: NextResponse.json({ error: "Trop de requêtes" }, { status: 429 }) };
  }
  return { userId: user.id };
}

/** Crée le lien public du récap, ou change ses réglages. */
export async function POST(request: Request) {
  try {
    const auth = await authorize();
    if ("response" in auth) return auth.response;

    const parsed = shareSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, role: true, isPrivate: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const result = await createOrUpdateShare({
      userId: user.id,
      isPrivate: user.isPrivate,
      visibility: parsed.data,
      now: new Date(),
      canPreview: canPreviewRecap(user, process.env.RECAP_PREVIEW_USER_IDS),
    });
    if ("error" in result) return recapError(result.error);

    const { id, showUsername, showPlayer } = result.share;
    const url = recapShareUrl(id, getRequestLocale(request));
    return NextResponse.json(
      { share: { id, url, showUsername, showPlayer } },
      { headers: NO_STORE }
    );
  } catch (error) {
    await reportError("recap.share.create", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

/** Retire le lien public, même après la fermeture du récap. */
export async function DELETE() {
  try {
    const auth = await authorize();
    if ("response" in auth) return auth.response;
    const now = new Date();
    // Un aperçu n'est jamais enregistré : avant l'ouverture, il n'y a rien à retirer.
    if (recapPhase(now) !== "BEFORE") await revokeShare(auth.userId, now);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    await reportError("recap.share.revoke", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
