import { NextResponse } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { checkRateLimit, getRateLimitIdentifier, recapImageRateLimit } from "@/lib/rate-limit";
import { NO_STORE } from "@/lib/recap/errors";
import { renderLinkImage } from "@/lib/recap/images/link-image";
import { getPublicRecap } from "@/lib/recap/share";
import { reportError } from "@/lib/report-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ locale: string; id: string }> };

/** Image 1200 x 630 du lien partagé. Relue à chaque requête : un lien retiré n'a plus d'image. */
export async function GET(_request: Request, { params }: Context) {
  try {
    if (!(await checkRateLimit(recapImageRateLimit, await getRateLimitIdentifier())).success) {
      return new NextResponse(null, { status: 429 });
    }
    const { locale, id } = await params;
    const shared = await getPublicRecap(id, null);
    if (!shared) return new NextResponse(null, { status: 404, headers: NO_STORE });
    return await renderLinkImage({
      recap: shared.recap,
      locale: isLocale(locale) ? locale : defaultLocale,
      headers: NO_STORE,
    });
  } catch (error) {
    await reportError("recap.link-image", error);
    return new NextResponse(null, { status: 500 });
  }
}
