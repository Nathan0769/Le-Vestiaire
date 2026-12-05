import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/get-current-user";
import prisma from "@/lib/prisma";
import { checkRateLimit, getRateLimitIdentifier, recapImageRateLimit } from "@/lib/rate-limit";
import { NO_STORE, recapError } from "@/lib/recap/errors";
import { pickScreen, renderRecapImage } from "@/lib/recap/images/render";
import { SCREEN_TYPES } from "@/lib/recap/schema";
import { getRecap } from "@/lib/recap/store";
import { canPreviewRecap, recapPhase } from "@/lib/recap/window";
import { reportError } from "@/lib/report-error";
import { getRequestLocale } from "@/lib/request-locale";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const flag = z.enum(["true", "false"]).transform((v) => v === "true");
const querySchema = z.strictObject({
  screen: z.enum(SCREEN_TYPES),
  showUsername: flag,
  showPlayer: flag,
});

/** Image 1080 x 1920 d'un écran du récap du membre connecté, pour une story. */
export async function GET(request: Request) {
  try {
    const now = new Date();
    if (recapPhase(now) === "CLOSED") return recapError("RECAP_CLOSED");

    const sessionUser = await getCurrentUser();
    if (!sessionUser) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    const identifier = await getRateLimitIdentifier(sessionUser.id);
    if (!(await checkRateLimit(recapImageRateLimit, identifier)).success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return NextResponse.json({ error: "Paramètres invalides" }, { status: 400 });
    const { screen: type, ...settings } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { id: true, username: true, role: true },
    });
    if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

    const canPreview = canPreviewRecap(user, process.env.RECAP_PREVIEW_USER_IDS);
    const result = await getRecap({ userId: user.id, now, canPreview });
    if (result.status === "HIDDEN") return recapError("RECAP_NOT_OPEN");
    if (result.status === "EMPTY") return recapError("RECAP_EMPTY");
    if (result.status === "NOT_READY") return recapError("RECAP_NOT_READY");

    const screen = pickScreen(result.data, type, settings);
    if (!screen) return recapError("RECAP_SCREEN_UNAVAILABLE");

    return await renderRecapImage({
      data: result.data,
      screen,
      settings,
      username: user.username,
      locale: getRequestLocale(request),
      headers: NO_STORE,
    });
  } catch (error) {
    await reportError("recap.image", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
