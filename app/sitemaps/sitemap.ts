import { MetadataRoute } from "next";
import prisma from "@/lib/prisma";
import { locales } from "@/i18n/locales";
import { localizedUrl } from "@/lib/site-url";
import { SUPPORTED_BRAND_SLUGS } from "@/lib/brand-utils";
import {
  JERSEYS_PER_SITEMAP,
  getSitemapIds,
  parseJerseyChunk,
} from "@/lib/sitemap-chunks";

const SEASON_URL_PATTERN = /^\d{4}(-\d{4})?$/;

function staticLocalizedEntries(
  path: string,
  opts: {
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }
): MetadataRoute.Sitemap {
  return locales.map((locale) => ({
    url: localizedUrl(locale, path),
    lastModified: new Date(),
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
  }));
}

const JERSEY_WHERE = { slug: { not: null } };

// Index servi par app/sitemap.xml/route.ts.
export async function generateSitemaps() {
  const jerseyCount = await prisma.jersey.count({ where: JERSEY_WHERE });
  return getSitemapIds(jerseyCount, JERSEYS_PER_SITEMAP).map((id) => ({ id }));
}

async function jerseyChunkEntries(chunk: number): Promise<MetadataRoute.Sitemap> {
  const jerseys = await prisma.jersey.findMany({
    select: {
      slug: true,
      imageUrl: true,
      updatedAt: true,
      club: {
        select: {
          id: true,
          league: {
            select: { id: true },
          },
        },
      },
    },
    where: JERSEY_WHERE,
    // Ordre stable : un maillot ne doit pas changer de fichier entre deux lectures.
    orderBy: { id: "asc" },
    skip: chunk * JERSEYS_PER_SITEMAP,
    take: JERSEYS_PER_SITEMAP,
  });

  return jerseys.map((jersey) => ({
    url: localizedUrl("fr", `/jerseys/${jersey.club.league.id}/clubs/${jersey.club.id}/jerseys/${jersey.slug}`),
    lastModified: jersey.updatedAt,
    changeFrequency: "monthly",
    priority: 0.6,
    images: jersey.imageUrl ? [jersey.imageUrl] : undefined,
  }));
}

export default async function sitemap({
  id,
}: {
  id: string;
}): Promise<MetadataRoute.Sitemap> {
  try {
    const chunk = parseJerseyChunk(id);
    if (chunk !== null) {
      return await jerseyChunkEntries(chunk);
    }
    if (id !== "pages") return [];

    // Static pages: list all 7 locales so Google crawls de/pt/nl/it
    const staticRoutes: MetadataRoute.Sitemap = [
      ...staticLocalizedEntries("", { changeFrequency: "weekly", priority: 1 }),
      ...staticLocalizedEntries("/jerseys", {
        changeFrequency: "daily",
        priority: 0.9,
      }),
      ...staticLocalizedEntries("/authentification", {
        changeFrequency: "monthly",
        priority: 0.75,
      }),
      ...staticLocalizedEntries("/authentification/adidas", {
        changeFrequency: "monthly",
        priority: 0.75,
      }),
      ...staticLocalizedEntries("/authentification/nike", {
        changeFrequency: "monthly",
        priority: 0.75,
      }),
      ...staticLocalizedEntries("/authentification/puma", {
        changeFrequency: "monthly",
        priority: 0.65,
      }),
      ...staticLocalizedEntries("/authentification/hummel", {
        changeFrequency: "monthly",
        priority: 0.55,
      }),
      ...staticLocalizedEntries("/authentification/supporter-vs-pro", {
        changeFrequency: "monthly",
        priority: 0.6,
      }),
    ];

    const leagues = await prisma.league.findMany({
      include: {
        clubs: {
          select: { id: true },
        },
      },
    });

    // Dynamic pages: French only — hreflang in HTML handles other locales
    const leagueAndClubRoutes: MetadataRoute.Sitemap = [];

    leagues.forEach((league) => {
      leagueAndClubRoutes.push({
        url: localizedUrl("fr", `/jerseys/${league.id}`),
        lastModified: new Date(),
        changeFrequency: "weekly",
        priority: 0.8,
      });

      league.clubs.forEach((club) => {
        leagueAndClubRoutes.push({
          url: localizedUrl("fr", `/jerseys/${league.id}/clubs/${club.id}`),
          lastModified: new Date(),
          changeFrequency: "monthly",
          priority: 0.7,
        });
      });
    });

    const brandRoutes: MetadataRoute.Sitemap = SUPPORTED_BRAND_SLUGS.map(
      (brand) => ({
        url: localizedUrl("fr", `/jerseys/marque/${brand}`),
        lastModified: new Date(),
        changeFrequency: "weekly",
        priority: 0.75,
      })
    );

    const distinctSeasons = await prisma.jersey.findMany({
      distinct: ["season"],
      select: { season: true },
    });

    const seasonRoutes: MetadataRoute.Sitemap = distinctSeasons
      .filter((s) => SEASON_URL_PATTERN.test(s.season))
      .map((s) => ({
        url: localizedUrl("fr", `/jerseys/saison/${s.season}`),
        lastModified: new Date(),
        changeFrequency: "weekly",
        priority: 0.7,
      }));

    // Profils publics : uniquement les collectionneurs qui ont explicitement
    // rendu leur profil visible (leaderboardAnonymous=false) avec un pseudo
    // choisi (usernameGenerated=false), non privé, et une collection non vide. Ce filtre
    // reflète exactement la logique noindex de la page profil : ne jamais
    // exposer dans le sitemap une URL que la page elle-même désindexe.
    const publicProfiles = await prisma.user.findMany({
      where: {
        leaderboardAnonymous: false,
        usernameGenerated: false,
        isPrivate: false,
        collection: { some: {} },
      },
      select: { username: true, updatedAt: true },
    });

    const profileRoutes: MetadataRoute.Sitemap = publicProfiles.map((user) => ({
      url: localizedUrl("fr", `/u/${user.username}/collection`),
      lastModified: user.updatedAt,
      changeFrequency: "weekly",
      priority: 0.5,
    }));

    console.log(
      `Sitemap généré : ${leagueAndClubRoutes.length} leagues/clubs + ${brandRoutes.length} marques + ${seasonRoutes.length} saisons + ${profileRoutes.length} profils + ${staticRoutes.length} pages statiques`
    );

    return [
      ...staticRoutes,
      ...leagueAndClubRoutes,
      ...brandRoutes,
      ...seasonRoutes,
      ...profileRoutes,
    ];
  } catch (error) {
    console.error("Erreur génération sitemap:", error);
    return [];
  }
}
