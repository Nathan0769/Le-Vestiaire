import prisma from "@/lib/prisma";
import { languageAlternates, localizedUrl } from "@/lib/site-url";
import { LeaguesPageClient } from "@/components/jerseys/leagues/leagues-page-client";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";

// Rendu à chaque visite : le cache ISR du catalogue coûtait plus en écritures
// Vercel (1,23 M unités en 6 jours) qu'il ne faisait gagner sur Neon (retour
// arrière du 2026-11-04, spec docs/specs/2026-10-27-cache-catalogue-neon.md).
export const dynamic = "force-dynamic";

const OG_LOCALES: Record<string, string> = {
  fr: "fr_FR",
  en: "en_US",
  es: "es_ES",
  de: "de_DE",
  pt: "pt_PT",
  nl: "nl_NL",
  it: "it_IT",
};


type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const tMeta = await getTranslations("CatalogueMetadata");

  const title = tMeta("title");
  const description = tMeta("description");
  const ogTitle = tMeta("ogTitle");

  const canonicalUrl = localizedUrl(locale, "/jerseys");

  return {
    title,
    description,
    openGraph: {
      title: ogTitle,
      description,
      url: canonicalUrl,
      siteName: "Le Vestiaire Foot",
      type: "website",
      locale: OG_LOCALES[locale] ?? "fr_FR",
      images: [
        {
          url: "https://le-vestiaire-foot.fr/icon.png",
          width: 1200,
          height: 630,
          alt: "Le Vestiaire Foot",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: ["https://le-vestiaire-foot.fr/icon.png"],
    },
    alternates: {
      canonical: canonicalUrl,
      languages: languageAlternates("/jerseys"),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export default async function MaillotsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [leagues, tBreadcrumb] = await Promise.all([
    prisma.league.findMany({
      orderBy: [{ tier: "asc" }, { name: "asc" }],
    }),
    getTranslations("BreadcrumbLabels"),
  ]);

  return (
    <>
      <BreadcrumbSchema
        items={[
          {
            name: tBreadcrumb("jerseys"),
            url: "https://le-vestiaire-foot.fr/jerseys",
          },
        ]}
      />
      <LeaguesPageClient leagues={leagues} />
    </>
  );
}
