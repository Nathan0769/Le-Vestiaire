import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestUser, createTestLeague, createTestClub, createTestJersey } from "@/__tests__/helpers/fixtures";
import "@/__tests__/setup.integration";

/**
 * Objectifs vus par un autre membre (spec, « Visibilité et sécurité ») : même règle que la
 * collection publique, puis filtre `isPublic`. Un objectif privé n'apparaît jamais.
 */

vi.mock("next-intl/server", async () => (await import("@/__tests__/helpers/next-intl-server")).nextIntlServerMock());
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  standardRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test-identifier"),
  checkRateLimit: vi.fn().mockResolvedValue({ success: true, limit: 100, remaining: 99, reset: 0 }),
}));
vi.mock("@/lib/redis", () => {
  const pipe = { incr: vi.fn(), expire: vi.fn(), set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { redis: { mget: vi.fn().mockResolvedValue([]), pipeline: vi.fn(() => pipe) } };
});
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/r2-storage")>()),
  getR2PresignedUrl: vi.fn().mockResolvedValue("https://test.r2.dev/photo.jpg"),
}));
vi.mock("@/lib/fx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/fx")>();
  return { ...actual, getRatesToEur: vi.fn().mockResolvedValue(actual.FX_FALLBACK_RATES) };
});

import { GET as getUserGoals } from "@/app/api/users/[username]/goals/route";
import { GET as getGoal } from "@/app/api/goals/[id]/route";
import { GET as getUserCollection } from "@/app/api/users/[username]/collection/route";

async function signIn(user: User) {
  const { getCurrentUser } = await import("@/lib/get-current-user");
  vi.mocked(getCurrentUser).mockResolvedValue(user as never);
}
const req = () => new Request("http://localhost");
const userParams = (username: string) => ({ params: Promise.resolve({ username }) });
const idParams = (id: string) => ({ params: Promise.resolve({ id }) });

async function ownerWithGoals(overrides: Partial<User> = {}) {
  const league = await createTestLeague({ id: "ligue-1", name: "Ligue 1" });
  const lyon = await createTestClub(league.id, { id: "lyon", name: "Olympique Lyonnais" });
  const jersey = await createTestJersey(lyon.id, { season: "2001-02" });
  const owner = await createTestUser(overrides);
  await prismaTest.userJersey.create({
    data: { userId: owner.id, jerseyId: jersey.id, condition: "GOOD", purchasePrice: 120, notes: "acheté à Gerland" },
  });
  const pub = await prismaTest.goal.create({ data: { userId: owner.id, kind: "CLUB_SINCE_2000", clubId: lyon.id } });
  const custom = await prismaTest.goal.create({ data: { userId: owner.id, kind: "CUSTOM", title: "Mes voyages" } });
  await prismaTest.goalSlot.create({ data: { goalId: custom.id, label: "Lyon", position: 0, jerseyId: jersey.id } });
  const hidden = await prismaTest.goal.create({ data: { userId: owner.id, kind: "FIFA_NATIONS", isPublic: false } });
  return { owner, pub, custom, hidden };
}

describe("objectifs vus par un autre membre", () => {
  beforeEach(() => vi.clearAllMocks());

  it("visiteur sur un compte public : objectifs publics seulement, en lecture seule", async () => {
    const { owner, hidden } = await ownerWithGoals();
    await signIn(await createTestUser());
    const res = await getUserGoals(req(), userParams(owner.username));
    expect(res.status).toBe(200);
    const { goals } = await res.json();
    expect(goals.map((g: { kind: string }) => g.kind).sort()).toEqual(["CLUB_SINCE_2000", "CUSTOM"]);
    expect(goals.every((g: { readOnly: boolean }) => g.readOnly)).toBe(true);
    expect(JSON.stringify(goals)).not.toContain(hidden.id);
  });

  it("abonné d'un compte privé : objectifs publics", async () => {
    const { owner } = await ownerWithGoals({ isPrivate: true });
    const follower = await createTestUser();
    await prismaTest.follow.create({ data: { followerId: follower.id, followingId: owner.id } });
    await signIn(follower);
    const res = await getUserGoals(req(), userParams(owner.username));
    expect(res.status).toBe(200);
    expect((await res.json()).goals).toHaveLength(2);
  });

  it("non-abonné d'un compte privé : refus, même code que la collection", async () => {
    const { owner, pub } = await ownerWithGoals({ isPrivate: true });
    await signIn(await createTestUser());
    const collection = await getUserCollection(req(), userParams(owner.username));
    for (const res of [await getUserGoals(req(), userParams(owner.username)), await getGoal(req(), idParams(pub.id))]) {
      expect(res.status).toBe(collection.status);
      expect((await res.json()).code).toBe("PROFILE_PRIVATE");
    }
  });

  it("compte bloqué : 403 ACCESS_BLOCKED", async () => {
    const { owner, pub } = await ownerWithGoals();
    const viewer = await createTestUser();
    await prismaTest.block.create({ data: { blockerId: owner.id, blockedId: viewer.id } });
    await signIn(viewer);
    for (const res of [await getUserGoals(req(), userParams(owner.username)), await getGoal(req(), idParams(pub.id))]) {
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("ACCESS_BLOCKED");
    }
  });

  it("objectif privé vu par un autre membre : absent de la liste, 404 sur le détail", async () => {
    const { owner, hidden } = await ownerWithGoals();
    await signIn(await createTestUser());
    const list = await (await getUserGoals(req(), userParams(owner.username))).json();
    expect(list.goals.find((g: { id: string }) => g.id === hidden.id)).toBeUndefined();
    const res = await getGoal(req(), idParams(hidden.id));
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("GOAL_NOT_FOUND");
  });

  it("ne sert jamais un champ que la collection publique ne sert pas (prix, notes)", async () => {
    const { owner, pub, custom } = await ownerWithGoals();
    await signIn(await createTestUser());
    const bodies = [
      await (await getUserGoals(req(), userParams(owner.username))).text(),
      await (await getGoal(req(), idParams(pub.id))).text(),
      await (await getGoal(req(), idParams(custom.id))).text(),
    ];
    for (const body of bodies) {
      expect(body).not.toMatch(/purchasePrice|purchaseCurrency|notes|Gerland|"120"|:120[,}]/);
    }
  });
});
