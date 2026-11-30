import type { Metadata } from "next";
import ClientWrapper from "@/components/home/client-wrapper";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { getOrganizationSchema, getWebSiteSchema } from "@/lib/site-entity";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const localeMap: Record<string, string> = {
    fr: "fr_FR",
    en: "en_US",
    es: "es_ES",
    de: "de_DE",
    pt: "pt_PT",
    nl: "nl_NL",
    it: "it_IT",
  };

  const titles: Record<string, string> = {
    fr: "Le Vestiaire Foot - Gérez votre Collection de Maillots de Foot | Application Gratuite",
    en: "The Locker Room - Manage Your Football Jersey Collection | Free App",
    es: "El Vestuario - Gestiona tu Colección de Camisetas de Fútbol | App Gratuita",
    de: "Le Vestiaire Foot - Verwalte deine Fußballtrikot-Sammlung | Kostenlose App",
    pt: "Le Vestiaire Foot - Gere a tua Coleção de Camisolas de Futebol | App Gratuita",
    nl: "Le Vestiaire Foot - Beheer je Voetbalshirts Collectie | Gratis App",
    it: "Le Vestiaire Foot - Gestisci la tua Collezione di Maglie da Calcio | App Gratuita",
  };

  const descriptions: Record<string, string> = {
    fr: "Cataloguez et gérez votre collection de maillots de football gratuitement. Créez votre wishlist à partager, identifiez les vrais des faux, et rejoignez une communauté de collectionneurs passionnés.",
    en: "Catalog and manage your football jersey collection for free. Create your shareable wishlist, authenticate real from fake, and join a passionate community of collectors.",
    es: "Cataloga y gestiona tu colección de camisetas de fútbol gratis. Crea tu lista de deseos para compartir, identifica las auténticas, y únete a una comunidad apasionada de coleccionistas.",
    de: "Katalogisiere und verwalte deine Fußballtrikot-Sammlung kostenlos. Erstelle eine teilbare Wunschliste, erkenne Fälschungen und tritt einer leidenschaftlichen Sammlergemeinschaft bei.",
    pt: "Cataloga e gere a tua coleção de camisolas de futebol gratuitamente. Cria a tua lista de desejos partilhável, autentica camisolas e junta-te a uma comunidade apaixonada de colecionadores.",
    nl: "Catalogiseer en beheer je voetbalshirts-collectie gratis. Maak je deelbare verlanglijst, herken echte van valse shirts en sluit je aan bij een gepassioneerde community van verzamelaars.",
    it: "Cataloga e gestisci la tua collezione di maglie da calcio gratuitamente. Crea la tua lista dei desideri da condividere, riconosci le maglie autentiche da quelle false e unisciti a una community appassionata di collezionisti.",
  };

  return {
    title: titles[locale] || titles.fr,
    description: descriptions[locale] || descriptions.fr,
    authors: [{ name: "Le Vestiaire" }],
    creator: "Le Vestiaire",
    publisher: "Le Vestiaire",
    metadataBase: new URL("https://le-vestiaire-foot.fr"),
    alternates: {
      canonical: `https://le-vestiaire-foot.fr/${locale}`,
      languages: {
        fr: "https://le-vestiaire-foot.fr/fr",
        en: "https://le-vestiaire-foot.fr/en",
        es: "https://le-vestiaire-foot.fr/es",
        de: "https://le-vestiaire-foot.fr/de",
        pt: "https://le-vestiaire-foot.fr/pt",
        nl: "https://le-vestiaire-foot.fr/nl",
        it: "https://le-vestiaire-foot.fr/it",
      },
    },
    openGraph: {
      title: titles[locale] || titles.fr,
      description: descriptions[locale] || descriptions.fr,
      url: `https://le-vestiaire-foot.fr/${locale}`,
      siteName: "Le Vestiaire",
      images: [
        {
          url: "https://le-vestiaire-foot.fr/icon.png",
          width: 1200,
          height: 630,
          alt: "Le Vestiaire Foot",
        },
      ],
      locale: localeMap[locale] || "fr_FR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: titles[locale] || titles.fr,
      description: descriptions[locale] || descriptions.fr,
      images: ["https://le-vestiaire-foot.fr/icon.png"],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    // Smart App Banner de Safari iOS sur toutes les pages (héritée par les pages,
    // aucune ne redéfinit `itunes`). Si l'app est installée, son bouton devient « Ouvrir ».
    itunes: {
      appId: "6808174449",
    },
    other: {
      "google-adsense-account": "ca-pub-1296292175464272",
    },
    verification: {
      google: process.env.NEXT_PUBLIC_GSC_VERIFICATION,
    },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: Props) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  // Sans locale explicite, next-intl la lit dans les en-tetes et rend toutes
  // les pages dynamiques : le cache ISR du catalogue ne s'appliquait jamais.
  setRequestLocale(locale);

  const messages = await getMessages();

  const organizationSchema = getOrganizationSchema(
    "Application gratuite pour gérer et partager votre collection de maillots de football."
  );

  const websiteSchema = getWebSiteSchema();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* impact.com exige `value` : l'API metadata ne génère que `content`,
            et le spread contourne le type de <meta>, qui ignore `value`. */}
        <meta
          {...{
            name: "impact-site-verification",
            value: "b359118c-3376-4d13-a188-27d03428023c",
          }}
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationSchema),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <NextIntlClientProvider messages={messages}>
          <ClientWrapper>{children}</ClientWrapper>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
