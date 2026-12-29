import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import {
  generousRateLimit,
  getRateLimitIdentifier,
  checkRateLimit,
} from "@/lib/rate-limit";
import { getCurrentUser } from "@/lib/get-current-user";
import { withCfsSubId } from "@/lib/cfs-affiliate";
import { findClubIdsByTokens } from "@/lib/club-search";
import { clubLookupTerms, jerseySearchWhere, MAX_SEARCH_LENGTH, parseJerseySearch } from "@/lib/jersey-search";

const querySchema = z.object({
  // Tronquée, jamais refusée : aucun appelant (Explorer iOS) ne doit recevoir de 400.
  search: z.string().min(1).transform((s) => s.slice(0, MAX_SEARCH_LENGTH)).optional(),
  // "recent" : choix d'un maillot dans un objectif. L'Explorer garde "name".
  sort: z.enum(["name", "recent"]).default("name"),
  clubId: z.string().optional(),
  leagueId: z.string().optional(),
  type: z
    .enum(["HOME", "AWAY", "THIRD", "FOURTH", "GOALKEEPER", "SPECIAL"])
    .optional(),
  season: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(500).default(30),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const identifier = await getRateLimitIdentifier(user?.id);
    const rateLimitResult = await checkRateLimit(generousRateLimit, identifier);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: "Trop de requêtes" },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      search: searchParams.get("search") ?? undefined,
      clubId: searchParams.get("clubId") ?? undefined,
      leagueId: searchParams.get("leagueId") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      season: searchParams.get("season") ?? undefined,
      sort: searchParams.get("sort") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Paramètres invalides", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { search, clubId, leagueId, type, season, sort, page, limit } = parsed.data;
    const skip = (page - 1) * limit;

    // Chaque mot doit trouver le club, la saison, le type ou le nom (lib/jersey-search.ts).
    // Le nom du maillot reste comparé tel quel (normaliser 56 000 noms en SQL
    // coûte ~600 ms) ; les clubs, sans accents, en une requête pour tous les mots.
    const parsedSearch = search ? parseJerseySearch(search) : null;
    const terms = parsedSearch ? clubLookupTerms(parsedSearch) : [];
    const clubIds = terms.length > 0 ? await findClubIdsByTokens(terms) : [];

    const where = {
      ...(parsedSearch && jerseySearchWhere(parsedSearch, clubIds)),
      ...(clubId && { clubId }),
      ...(leagueId && { club: { leagueId } }),
      ...(type && { type }),
      ...(season && { season }),
    };

    const [jerseys, total] = await Promise.all([
      prisma.jersey.findMany({
        where,
        skip,
        take: limit,
        orderBy:
          sort === "recent"
            ? [{ season: "desc" as const }, { type: "asc" as const }, { variant: "asc" as const }]
            : { name: "asc" as const },
        include: {
          club: {
            include: {
              league: true,
            },
          },
          cfsAvailability: {
            select: {
              id: true,
              price: true,
              promoPrice: true,
              affiliateUrl: true,
            },
          },
        },
      }),
      prisma.jersey.count({ where }),
    ]);

    const formattedJerseys = jerseys.map((j) => ({
      ...j,
      cfsAvailability: j.cfsAvailability
        ? {
            ...j.cfsAvailability,
            // Route appelée par l'app seule (le web lit la base) : emplacement iOS.
            affiliateUrl: withCfsSubId(j.cfsAvailability.affiliateUrl, `ios-fiche-${j.id}`),
            price: Number(j.cfsAvailability.price),
            promoPrice:
              j.cfsAvailability.promoPrice !== null
                ? Number(j.cfsAvailability.promoPrice)
                : null,
          }
        : null,
    }));

    return NextResponse.json({
      jerseys: formattedJerseys,
      pagination: {
        total,
        page,
        limit,
        hasMore: skip + jerseys.length < total,
      },
    });
  } catch (error) {
    console.error("GET /api/jerseys error:", error);
    return NextResponse.json(
      { error: "Erreur serveur interne" },
      { status: 500 }
    );
  }
}
