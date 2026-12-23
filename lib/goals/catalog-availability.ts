import prisma from "@/lib/prisma";
import { redis } from "@/lib/redis";
import type { CatalogAvailability } from "@/lib/goals/progress";

export interface CatalogClub {
  name: string;
  logoUrl: string;
  leagueId: string;
}

export interface CatalogData extends CatalogAvailability {
  clubs: Map<string, CatalogClub>;
}

type Cached = (CatalogClub & { seasons: string[] }) | { missing: true };

/**
 * Clubs des objectifs (nom, logo, ligue, saisons présentes au catalogue) : donnée commune
 * à tous les membres, mise en cache 6 h par club pour éviter de réveiller Neon à chaque
 * lecture d'objectif. Redis indisponible : lecture directe en base, jamais d'erreur.
 */
const TTL_SECONDS = 6 * 60 * 60;
const key = (clubId: string) => `goals:catalog:v1:${clubId}`;

export async function loadCatalogAvailability(clubIds: string[]): Promise<CatalogData> {
  const ids = [...new Set(clubIds)];
  const clubSeasons = new Map<string, Set<string>>();
  const clubs = new Map<string, CatalogClub>();
  if (ids.length === 0) return { clubSeasons, clubs };

  const keep = (id: string, value: Cached) => {
    if ("missing" in value) return;
    clubs.set(id, { name: value.name, logoUrl: value.logoUrl, leagueId: value.leagueId });
    if (value.seasons.length > 0) clubSeasons.set(id, new Set(value.seasons));
  };

  let cached: (Cached | null)[] = [];
  try {
    cached = await redis.mget<(Cached | null)[]>(...ids.map(key));
  } catch {
    cached = [];
  }

  const missing: string[] = [];
  ids.forEach((id, i) => {
    const value = cached[i];
    if (value && typeof value === "object") keep(id, value);
    else missing.push(id);
  });
  if (missing.length === 0) return { clubSeasons, clubs };

  const rows = await prisma.club.findMany({
    where: { id: { in: missing } },
    select: { id: true, name: true, logoUrl: true, leagueId: true, jerseys: { select: { season: true }, distinct: ["season"] } },
  });
  const fresh = new Map<string, Cached>(missing.map((id) => [id, { missing: true }]));
  for (const r of rows) {
    fresh.set(r.id, { name: r.name, logoUrl: r.logoUrl, leagueId: r.leagueId, seasons: r.jerseys.map((j) => j.season) });
  }
  for (const [id, value] of fresh) keep(id, value);

  try {
    const pipe = redis.pipeline();
    for (const [id, value] of fresh) pipe.set(key(id), value, { ex: TTL_SECONDS });
    await pipe.exec();
  } catch {
    // Cache facultatif.
  }
  return { clubSeasons, clubs };
}
