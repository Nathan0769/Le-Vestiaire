import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GOLD_BUTTON } from "@/components/recap/recap-style";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/routing";
import { buildAuthUrl, withRef } from "@/lib/auth-gate";
import { getCurrentUser } from "@/lib/get-current-user";
import { RECAP_YEAR } from "@/lib/recap/window";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ref?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Recap.express" });
  return { title: `${t("title")} | Le Vestiaire Foot`, robots: { index: false, follow: true } };
}

/** Page simple vers l'inscription, en attendant le bilan express. La source `ref` suit le visiteur. */
export default async function ExpressRecapPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { ref } = await searchParams;
  // Sans langue : redirect, Link et le returnTo relu après connexion ajoutent celle affichée.
  const recapPath = `/bilan/${RECAP_YEAR}/moi`;
  if (await getCurrentUser()) redirect({ href: recapPath, locale });

  const t = await getTranslations("Recap.express");
  const returnTo = withRef(recapPath, new URLSearchParams(typeof ref === "string" ? { ref } : {}).toString());
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold text-balance">{t("title")}</h1>
      <p className="text-muted-foreground">{t("text")}</p>
      <div className="mt-2 flex w-full flex-col gap-2">
        <Button asChild className={`h-12 ${GOLD_BUTTON}`}><Link href={buildAuthUrl("signUp", returnTo)}>{t("signUp")}</Link></Button>
        <Button asChild variant="ghost" className="h-12"><Link href={buildAuthUrl("login", returnTo)}>{t("login")}</Link></Button>
      </div>
    </div>
  );
}
