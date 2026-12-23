import prisma from "@/lib/prisma";
import type { Goal } from "@prisma/client";
import { loadCatalogAvailability, type CatalogData } from "@/lib/goals/catalog-availability";
import type { JerseyRef } from "@/lib/goals/serialize";
export { loadCatalogAvailability } from "@/lib/goals/catalog-availability";
import {
  catalogClubIds,
  computeGoalSlots,
  summarize,
  type CollectionEntry,
  type CustomSlotInput,
  type GoalSummary,
  type SlotView,
} from "@/lib/goals/progress";

/** Collection d'un membre, réduite à ce que le moteur des objectifs lit. Photo = photo du catalogue. */
export async function loadCollectionEntries(userId: string): Promise<CollectionEntry[]> {
  const rows = await prisma.userJersey.findMany({
    where: { userId },
    select: {
      id: true,
      jerseyId: true,
      version: true,
      createdAt: true,
      jersey: { select: { clubId: true, name: true, season: true, type: true, imageUrl: true, slug: true, club: { select: { leagueId: true } } } },
    },
  });
  return rows.map((r) => ({
    userJerseyId: r.id,
    jerseyId: r.jerseyId,
    clubId: r.jersey.clubId,
    season: r.jersey.season,
    type: r.jersey.type,
    version: r.version,
    addedAt: r.createdAt,
    imageUrl: r.jersey.imageUrl,
    slug: r.jersey.slug,
    leagueId: r.jersey.club.leagueId,
    name: r.jersey.name,
  }));
}

export type GoalRow = Goal & { slots: CustomSlotInput[] };

export interface ComputedGoal {
  goal: GoalRow;
  slots: SlotView[];
  summary: GoalSummary;
}

const slotSelect = { id: true, label: true, position: true, jerseyId: true, userJerseyId: true } as const;

/** Calcule des objectifs déjà lus : 1 requête collection + disponibilité catalogue (cache Redis). */
export async function computeGoals(
  userId: string,
  goals: GoalRow[],
  { today }: { today: Date }
): Promise<{ computed: ComputedGoal[]; catalog: CatalogData }> {
  if (goals.length === 0) return { computed: [], catalog: { clubSeasons: new Map(), clubs: new Map() } };
  const [entries, catalog] = await Promise.all([
    loadCollectionEntries(userId),
    loadCatalogAvailability(catalogClubIds(goals)),
  ]);
  const computed = goals.map((goal) => {
    const slots = computeGoalSlots(goal, entries, catalog, today);
    return { goal, slots, summary: summarize(slots) };
  });
  return { computed, catalog };
}

export const goalInclude = { slots: { select: slotSelect } } as const;

/**
 * Objectifs d'un membre avec leurs cases, calculés à la lecture : 3 requêtes au plus
 * (objectifs, collection, catalogue en cas de défaut de cache). Rien n'est écrit.
 */
export async function loadGoalsForUser(
  userId: string,
  { today, onlyPublic = false }: { today: Date; onlyPublic?: boolean }
): Promise<{ computed: ComputedGoal[]; catalog: CatalogData }> {
  const goals = await prisma.goal.findMany({
    where: { userId, ...(onlyPublic ? { isPublic: true } : {}) },
    include: goalInclude,
    orderBy: { createdAt: "asc" },
  });
  return computeGoals(userId, goals, { today });
}

/**
 * Détail seulement : maillots visés par les cases libres et maillot proposé pour la wishlist
 * de chaque case vide (saison présente au catalogue, domicile d'abord). Une requête.
 */
export async function loadDetailJerseys(c: ComputedGoal): Promise<{ jerseys: Map<string, JerseyRef>; suggestions: Map<string, JerseyRef> }> {
  const targets = c.goal.slots.map((s) => s.jerseyId).filter((id): id is string => id !== null);
  const pairs = c.goal.kind === "CUSTOM"
    ? []
    : c.slots
        .filter((s) => s.state === "empty" && s.seasonInCatalog && s.clubId && s.season)
        .map((s) => ({ clubId: s.clubId as string, season: s.season as string }));
  const jerseys = new Map<string, JerseyRef>();
  const suggestions = new Map<string, JerseyRef>();
  if (targets.length === 0 && pairs.length === 0) return { jerseys, suggestions };

  const rows = await prisma.jersey.findMany({
    where: { OR: [...(targets.length ? [{ id: { in: targets } }] : []), ...pairs] },
    select: { id: true, name: true, slug: true, imageUrl: true, season: true, type: true, clubId: true, club: { select: { leagueId: true } } },
    orderBy: { id: "asc" },
  });
  const wanted = new Set(pairs.map((p) => `${p.clubId}:${p.season}`));
  for (const r of rows) {
    const ref: JerseyRef = {
      userJerseyId: null, jerseyId: r.id, name: r.name, slug: r.slug, imageUrl: r.imageUrl,
      season: r.season, type: r.type, clubId: r.clubId, leagueId: r.club.leagueId,
    };
    jerseys.set(r.id, ref);
    const key = `${r.clubId}:${r.season}`;
    if (!wanted.has(key)) continue;
    const current = suggestions.get(key);
    if (!current || (current.type !== "HOME" && r.type === "HOME")) suggestions.set(key, ref);
  }
  return { jerseys, suggestions };
}
