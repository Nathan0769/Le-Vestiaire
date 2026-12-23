import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestUser, createTestLeague, createTestClub, createTestJersey } from "@/__tests__/helpers/fixtures";
import "@/__tests__/setup.integration";

// Cache Redis absent des tests d'intégration : toujours un défaut de cache.
vi.mock("@/lib/redis", () => ({ redis: { mget: vi.fn().mockResolvedValue([]), mset: vi.fn(), expire: vi.fn(), pipeline: vi.fn() } }));

import { loadCollectionEntries, loadCatalogAvailability } from "@/lib/goals/load";

async function seed() {
  const league = await createTestLeague({ id: "ligue-1", name: "Ligue 1" });
  const lyon = await createTestClub(league.id, { id: "lyon", name: "Olympique Lyonnais" });
  const titre = await createTestJersey(lyon.id, { season: "2001-02", type: "HOME", imageUrl: "https://img/lyon-0102.jpg" });
  const autre = await createTestJersey(lyon.id, { season: "2010-11", type: "AWAY", variant: 1 });
  const user = await createTestUser();
  const uj = await prismaTest.userJersey.create({ data: { userId: user.id, jerseyId: titre.id, condition: "GOOD", version: "REPLICA" } });
  return { user, lyon, titre, autre, uj };
}

describe("lecture des objectifs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lit la collection d'un membre avec club, saison, type, version et photo du catalogue", async () => {
    const { user, titre, uj } = await seed();
    const entries = await loadCollectionEntries(user.id);
    expect(entries).toEqual([
      {
        userJerseyId: uj.id,
        jerseyId: titre.id,
        clubId: "lyon",
        season: "2001-02",
        type: "HOME",
        version: "REPLICA",
        addedAt: uj.createdAt,
        imageUrl: "https://img/lyon-0102.jpg",
        slug: null,
        leagueId: "ligue-1",
        name: titre.name,
      },
    ]);
  });

  it("donne les saisons présentes au catalogue par club", async () => {
    await seed();
    const catalog = await loadCatalogAvailability(["lyon", "absent"]);
    expect([...(catalog.clubSeasons.get("lyon") ?? [])].sort()).toEqual(["2001-02", "2010-11"]);
    expect(catalog.clubSeasons.has("absent")).toBe(false);
  });

  it("assemble les objectifs d'un membre en 3 requêtes au plus", async () => {
    const { user, uj } = await seed();
    await prismaTest.goal.create({ data: { userId: user.id, kind: "CHAMPIONS_BIG5" } });
    await prismaTest.goal.create({ data: { userId: user.id, kind: "CLUB_SINCE_2000", clubId: "lyon" } });
    const custom = await prismaTest.goal.create({ data: { userId: user.id, kind: "CUSTOM", title: "Voyages" } });
    await prismaTest.goalSlot.create({ data: { goalId: custom.id, label: "Lyon", position: 0, userJerseyId: uj.id } });

    // Compte les opérations Prisma de ce seul appel : client étendu branché à la place de prismaTest.
    let operations = 0;
    const counting = prismaTest.$extends({
      query: { $allModels: { async $allOperations({ args, query }) { operations += 1; return query(args); } } },
    });
    vi.resetModules();
    vi.doMock("@/lib/prisma", () => ({ default: counting }));
    const { loadGoalsForUser: load } = await import("@/lib/goals/load");
    const { computed: goals } = await load(user.id, { today: new Date("2026-12-23T12:00:00Z") });
    vi.doUnmock("@/lib/prisma");
    expect(operations).toBeGreaterThan(0);
    expect(operations).toBeLessThanOrEqual(3);

    const byKind = Object.fromEntries(goals.map((g) => [g.goal.kind, g]));
    const ligue1 = byKind.CHAMPIONS_BIG5.slots.find((s) => s.key === "ligue-1:2001-02");
    expect(ligue1?.state).toBe("filled");
    expect(ligue1?.badge).toBe(true);
    expect(byKind.CLUB_SINCE_2000.summary.filled).toBe(1);
    expect(byKind.CLUB_SINCE_2000.summary.total).toBe(27);
    expect(byKind.CUSTOM.summary).toMatchObject({ filled: 1, total: 1 });
  });
});
