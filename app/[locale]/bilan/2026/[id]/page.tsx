import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { recapFonts } from "@/components/recap/recap-fonts";
import { GOLD_BUTTON } from "@/components/recap/recap-style";
import { RecapSheet } from "@/components/recap/recap-sheet";
import { RemoveSharedRecap } from "@/components/recap/remove-shared-recap";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/get-current-user";
import type { PublicRecap } from "@/lib/recap/public";
import { recapShareUrl } from "@/lib/recap/response";
import { getPublicRecap } from "@/lib/recap/share";
import { RECAP_YEAR } from "@/lib/recap/window";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; id: string }> };

/** Une seule lecture pour la page et ses métadonnées. Lien retiré, compte privé ou banni : null. */
const loadShared = cache(async (id: string) => getPublicRecap(id, (await getCurrentUser())?.id ?? null));

function titleKey({ kind, username }: PublicRecap) {
  if (kind === "SEASON") return username ? "seasonTitleOf" : "seasonTitle";
  return username ? "lockerTitleOf" : "lockerTitle";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const robots = { index: false, follow: false };
  const shared = await loadShared(id);
  if (!shared) return { title: "Le Vestiaire Foot", robots };

  const t = await getTranslations({ locale, namespace: "Recap.shared" });
  const title = t(titleKey(shared.recap), { username: shared.recap.username ?? "" });
  const url = recapShareUrl(id, locale as Locale);
  // L'adresse change avec les réglages : les réseaux rechargent l'image.
  const image = { url: `${url}/image?v=${shared.updatedAt.getTime()}`, width: 1200, height: 630, alt: title };
  return {
    title,
    description: t("description"),
    robots,
    alternates: { canonical: url },
    openGraph: { title, description: t("description"), url, siteName: "Le Vestiaire", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description: t("description"), images: [image.url] },
  };
}

/** Bilan partagé : la feuille de match, et rien d'autre, comme annoncé au membre. */
export default async function SharedRecapPage({ params }: Props) {
  const { id } = await params;
  const shared = await loadShared(id);
  const sheet = shared?.recap.screens.find((s) => s.type === "final");
  if (!shared || !sheet) notFound();

  const t = await getTranslations("Recap.shared");
  const { kind, username } = shared.recap;
  return (
    <div className="mx-auto max-w-md space-y-5 p-4 pb-12 sm:pt-8">
      <div className={`${recapFonts} @container rounded-3xl bg-[#0A1428] p-6`}>
        <RecapSheet screen={sheet} kind={kind} username={username} />
        <p className="mt-5 border-t-2 border-dashed border-white/40 pt-4 text-[15px] text-[#D9BE96]">le-vestiaire-foot.fr</p>
      </div>
      {shared.viewerIsOwner ? (
        <div className="flex flex-col gap-2">
          <Button asChild className={`h-12 ${GOLD_BUTTON}`}><Link href={`/bilan/${RECAP_YEAR}/moi`}>{t("open")}</Link></Button>
          <RemoveSharedRecap />
        </div>
      ) : (
        <Button asChild className={`h-auto min-h-12 w-full whitespace-normal ${GOLD_BUTTON}`}>
          <Link href={`/bilan/${RECAP_YEAR}/express?ref=bilan-partage`}>{t("cta")}</Link>
        </Button>
      )}
    </div>
  );
}
