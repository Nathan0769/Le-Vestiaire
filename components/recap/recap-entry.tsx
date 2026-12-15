import { ChevronRight, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getRecapEntry, type RecapEntry as Entry } from "@/lib/recap/entry";
import { RECAP_YEAR, recapTeaser } from "@/lib/recap/window";
import { reportError } from "@/lib/report-error";
import { RecapBanner, type RecapBannerVariant } from "./recap-banner";

/**
 * Place du récap sur l'accueil et la page Collection, pour les membres connectés : teaser avant
 * l'ouverture (la date suffit, sans lecture en base), entrée du 4 au 31 janvier, rien ensuite.
 */
export async function RecapEntry({ user, variant }: { user: { id: string; role?: string | null }; variant: RecapBannerVariant }) {
  const t = await getTranslations("Recap");
  const now = new Date();
  let entry: Entry = null;
  try {
    entry = await getRecapEntry(user, now);
  } catch (error) {
    // Ni l'accueil ni la collection ne tombent à cause du récap.
    await reportError("recap.entry", error);
  }

  if (entry === "EMPTY") {
    return (
      <RecapBanner variant={variant} title={t("screens.intro.locker")} text={t("page.empty")} action={{ href: "/jerseys", label: t("teaser.cta"), icon: Plus }} />
    );
  }
  if (entry) {
    const title = entry === "SEASON" ? `${t("screens.intro.season")} ${RECAP_YEAR}` : t("screens.intro.locker");
    return <RecapBanner variant={variant} title={title} text={t("page.ready")} action={{ href: `/bilan/${RECAP_YEAR}/moi`, label: t("page.open"), icon: ChevronRight }} />;
  }
  const teaser = recapTeaser(now);
  if (!teaser) return null;
  return (
    <RecapBanner
      variant={variant}
      title={t("teaser.title")}
      text={t(`teaser.${teaser}`)}
      action={teaser === "add" ? { href: "/jerseys", label: t("teaser.cta"), icon: Plus } : undefined}
    />
  );
}
