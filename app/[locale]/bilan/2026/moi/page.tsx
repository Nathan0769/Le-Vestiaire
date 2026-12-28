import type { Metadata } from "next";
import { localizedPath } from "@/lib/site-url";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { RecapView } from "@/components/recap/recap-view";
import { buildAuthUrl } from "@/lib/auth-gate";
import { getCurrentUser } from "@/lib/get-current-user";
import { RECAP_YEAR } from "@/lib/recap/window";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Recap.screens.intro" });
  return { title: `${t("season")} ${RECAP_YEAR} | Le Vestiaire Foot`, robots: { index: false, follow: false } };
}

/** Récap du membre connecté. Les données viennent de l'API, qui vérifie la session et la phase. */
export default async function MyRecapPage({ params }: Props) {
  const { locale } = await params;
  if (!(await getCurrentUser())) redirect(localizedPath(locale, buildAuthUrl("login", localizedPath(locale, `/bilan/${RECAP_YEAR}/moi`))));
  return <RecapView />;
}
