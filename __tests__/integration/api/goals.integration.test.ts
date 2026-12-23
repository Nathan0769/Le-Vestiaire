import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestUser, createTestLeague, createTestClub, createTestJersey } from "@/__tests__/helpers/fixtures";
import "@/__tests__/setup.integration";

vi.mock("next-intl/server", async () => (await import("@/__tests__/helpers/next-intl-server")).nextIntlServerMock());
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  standardRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test-identifier"),
  checkRateLimit: vi.fn().mockResolvedValue({ success: true, limit: 100, remaining: 99, reset: 0 }),
}));
const redisMock = vi.hoisted(() => {
  const pipe = { incr: vi.fn(), expire: vi.fn(), set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { pipe, redis: { mget: vi.fn().mockResolvedValue([]), pipeline: vi.fn(() => pipe) } };
});
vi.mock("@/lib/redis", () => ({ redis: redisMock.redis }));

import { GET as listGoals, POST as createGoal } from "@/app/api/goals/route";
import { GET as getGoal, PATCH as patchGoal, DELETE as deleteGoal } from "@/app/api/goals/[id]/route";
import { POST as addSlot } from "@/app/api/goals/[id]/slots/route";
import { PATCH as patchSlot, DELETE as deleteSlot } from "@/app/api/goals/[id]/slots/[slotId]/route";

async function signIn(user: User | null) {
  const { getCurrentUser } = await import("@/lib/get-current-user");
  vi.mocked(getCurrentUser).mockResolvedValue(user as never);
}

const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/goals", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });
const idParams = (id: string) => ({ params: Promise.resolve({ id }) });
const slotParams = (id: string, slotId: string) => ({ params: Promise.resolve({ id, slotId }) });

async function seedCatalog() {
  const league = await createTestLeague({ id: "ligue-1", name: "Ligue 1" });
  const lyon = await createTestClub(league.id, { id: "lyon", name: "Olympique Lyonnais" });
  const jersey = await createTestJersey(lyon.id, { season: "2001-02" });
  return { lyon, jersey };
}

describe("GET /api/goals", () => {
  beforeEach(() => vi.clearAllMocks());

  it("refuse sans session", async () => {
    await signIn(null);
    expect((await listGoals(new Request("http://localhost/api/goals"))).status).toBe(401);
  });

  it("sert mes objectifs avec leur progression et le titre dans ma langue", async () => {
    const { lyon } = await seedCatalog();
    const me = await createTestUser();
    await prismaTest.goal.create({ data: { userId: me.id, kind: "CLUB_SINCE_2000", clubId: lyon.id } });
    await signIn(me);

    const res = await listGoals(new Request("http://localhost/api/goals", { headers: { "accept-language": "en" } }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.goals).toHaveLength(1);
    expect(body.goals[0]).toMatchObject({ kind: "CLUB_SINCE_2000", title: "Olympique Lyonnais since 2000", filled: 0, readOnly: false });
  });
});

describe("POST /api/goals", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crée chaque type d'objectif et compte la création", async () => {
    const { lyon } = await seedCatalog();
    const me = await createTestUser();
    await signIn(me);

    for (const body of [{ kind: "CHAMPIONS_BIG5" }, { kind: "FIFA_NATIONS" }, { kind: "CLUB_SINCE_2000", clubId: lyon.id }, { kind: "CUSTOM", title: "Mes voyages" }]) {
      const res = await createGoal(json(body));
      expect(res.status).toBe(201);
    }
    expect(await prismaTest.goal.count({ where: { userId: me.id } })).toBe(4);
    expect(redisMock.pipe.incr).toHaveBeenCalledWith(expect.stringMatching(/^goals:created:FIFA_NATIONS:\d{4}-\d{2}$/));
  });

  it("refuse deux fois le même objectif prédéfini ou le même club", async () => {
    const { lyon } = await seedCatalog();
    const me = await createTestUser();
    await signIn(me);
    await createGoal(json({ kind: "CHAMPIONS_BIG5" }));
    await createGoal(json({ kind: "CLUB_SINCE_2000", clubId: lyon.id }));

    for (const body of [{ kind: "CHAMPIONS_BIG5" }, { kind: "CLUB_SINCE_2000", clubId: lyon.id }]) {
      const res = await createGoal(json(body));
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ code: "GOAL_ALREADY_FOLLOWED" });
    }
  });

  it("refuse un club inconnu", async () => {
    const me = await createTestUser();
    await signIn(me);
    const res = await createGoal(json({ kind: "CLUB_SINCE_2000", clubId: "inconnu" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: "GOAL_CLUB_NOT_FOUND" });
  });

  it("refuse le 21e objectif suivi", async () => {
    const me = await createTestUser({ plan: "PRO" });
    await prismaTest.goal.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ userId: me.id, kind: "CUSTOM" as const, title: `O${i}` })) });
    await signIn(me);
    const res = await createGoal(json({ kind: "FIFA_NATIONS" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "GOAL_LIMIT_REACHED" });
  });

  it("refuse un 2e objectif libre sans Supporter et compte l'offre affichée sur iOS", async () => {
    const me = await createTestUser();
    await signIn(me);
    await createGoal(json({ kind: "CUSTOM", title: "Voyages" }));
    const res = await createGoal(json({ kind: "CUSTOM", title: "Cadeaux" }, { "x-app-version": "1.9" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "GOAL_FREE_LIMIT" });
    expect(redisMock.pipe.incr).toHaveBeenCalledWith(expect.stringMatching(/^goals:supporter_offer:ios:\d{4}-\d{2}$/));
  });

  it("accepte un 2e objectif libre pour un Supporter", async () => {
    const me = await createTestUser({ plan: "PRO" });
    await signIn(me);
    await createGoal(json({ kind: "CUSTOM", title: "Voyages" }));
    expect((await createGoal(json({ kind: "CUSTOM", title: "Cadeaux" }))).status).toBe(201);
  });

  it("refuse un titre avec du HTML", async () => {
    const me = await createTestUser();
    await signIn(me);
    expect((await createGoal(json({ kind: "CUSTOM", title: "<script>x</script>" }))).status).toBe(400);
  });
});

describe("/api/goals/[id]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sert le détail à son propriétaire, avec les cases", async () => {
    await seedCatalog();
    const me = await createTestUser();
    const goal = await prismaTest.goal.create({ data: { userId: me.id, kind: "CHAMPIONS_BIG5" } });
    await signIn(me);
    const res = await getGoal(new Request("http://localhost"), idParams(goal.id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.goal.slots).toHaveLength(129);
    expect(body.goal.groups).toHaveLength(5);
  });

  it("répond 404 à un autre membre sur un objectif privé, en lecture comme en écriture", async () => {
    const owner = await createTestUser();
    const goal = await prismaTest.goal.create({ data: { userId: owner.id, kind: "FIFA_NATIONS", isPublic: false } });
    await signIn(await createTestUser());
    for (const res of [
      await getGoal(new Request("http://localhost"), idParams(goal.id)),
      await patchGoal(json({ isPublic: true }), idParams(goal.id)),
      await deleteGoal(new Request("http://localhost", { method: "DELETE" }), idParams(goal.id)),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ code: "GOAL_NOT_FOUND" });
    }
    expect(await prismaTest.goal.count()).toBe(1);
  });

  it("modifie le titre et la visibilité, puis supprime", async () => {
    const me = await createTestUser();
    const goal = await prismaTest.goal.create({ data: { userId: me.id, kind: "CUSTOM", title: "Voyages" } });
    await signIn(me);
    const res = await patchGoal(json({ title: "Mes voyages", isPublic: false }), idParams(goal.id));
    expect(res.status).toBe(200);
    expect(await prismaTest.goal.findUnique({ where: { id: goal.id } })).toMatchObject({ title: "Mes voyages", isPublic: false });
    expect((await deleteGoal(new Request("http://localhost", { method: "DELETE" }), idParams(goal.id))).status).toBe(200);
    expect(await prismaTest.goal.count()).toBe(0);
  });

  it("garde le plus ancien objectif libre modifiable après la fin de l'abonnement, les autres en lecture seule", async () => {
    const me = await createTestUser({ plan: "FREE" });
    const oldest = await prismaTest.goal.create({ data: { userId: me.id, kind: "CUSTOM", title: "Voyages", createdAt: new Date("2026-01-01") } });
    const extra = await prismaTest.goal.create({ data: { userId: me.id, kind: "CUSTOM", title: "Cadeaux", createdAt: new Date("2026-02-01") } });
    await signIn(me);

    expect((await patchGoal(json({ title: "Voyages 2027" }), idParams(oldest.id))).status).toBe(200);
    const res = await patchGoal(json({ title: "Cadeaux 2027" }), idParams(extra.id));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "GOAL_READ_ONLY" });
    const list = await (await listGoals(new Request("http://localhost/api/goals"))).json();
    expect(list.goals.find((g: { id: string }) => g.id === extra.id).readOnly).toBe(true);
  });
});

describe("cases d'un objectif libre", () => {
  beforeEach(() => vi.clearAllMocks());

  async function customGoal(user: User) {
    return prismaTest.goal.create({ data: { userId: user.id, kind: "CUSTOM", title: "Voyages" } });
  }

  it("ajoute, renomme et retire une case ; refuse un nom avec du HTML", async () => {
    const { jersey } = await seedCatalog();
    const me = await createTestUser();
    const goal = await customGoal(me);
    await signIn(me);

    const res = await addSlot(json({ label: "Lyon", jerseyId: jersey.id }), idParams(goal.id));
    expect(res.status).toBe(201);
    const { slot } = await res.json();
    expect((await patchSlot(json({ label: "Lyon 2002" }), slotParams(goal.id, slot.id))).status).toBe(200);
    expect((await addSlot(json({ label: "<b>x</b>" }), idParams(goal.id))).status).toBe(400);
    expect((await deleteSlot(new Request("http://localhost", { method: "DELETE" }), slotParams(goal.id, slot.id))).status).toBe(200);
    expect(await prismaTest.goalSlot.count()).toBe(0);
  });

  it("refuse une case sur un objectif prédéfini", async () => {
    const me = await createTestUser();
    const goal = await prismaTest.goal.create({ data: { userId: me.id, kind: "FIFA_NATIONS" } });
    await signIn(me);
    const res = await addSlot(json({ label: "Lyon" }), idParams(goal.id));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "GOAL_NOT_CUSTOM" });
  });

  it("refuse la 101e case", async () => {
    const me = await createTestUser();
    const goal = await customGoal(me);
    await prismaTest.goalSlot.createMany({ data: Array.from({ length: 100 }, (_, i) => ({ goalId: goal.id, label: `C${i}`, position: i })) });
    await signIn(me);
    const res = await addSlot(json({ label: "Trop" }), idParams(goal.id));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "GOAL_SLOT_LIMIT" });
  });

  it("refuse le même maillot deux fois dans un objectif", async () => {
    const { jersey } = await seedCatalog();
    const me = await createTestUser();
    const uj = await prismaTest.userJersey.create({ data: { userId: me.id, jerseyId: jersey.id, condition: "GOOD" } });
    const goal = await customGoal(me);
    await signIn(me);
    await addSlot(json({ label: "A", jerseyId: jersey.id, userJerseyId: uj.id }), idParams(goal.id));
    for (const body of [{ label: "B", jerseyId: jersey.id }, { label: "C", userJerseyId: uj.id }]) {
      const res = await addSlot(json(body), idParams(goal.id));
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ code: "GOAL_SLOT_DUPLICATE" });
    }
  });

  it("refuse le maillot de collection d'un autre membre", async () => {
    const { jersey } = await seedCatalog();
    const other = await createTestUser();
    const uj = await prismaTest.userJersey.create({ data: { userId: other.id, jerseyId: jersey.id, condition: "GOOD" } });
    const me = await createTestUser();
    const goal = await customGoal(me);
    await signIn(me);
    const res = await addSlot(json({ label: "A", userJerseyId: uj.id }), idParams(goal.id));
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: "COLLECTION_ITEM_NOT_FOUND" });
  });

  it("refuse d'écrire dans un objectif libre en lecture seule", async () => {
    const me = await createTestUser({ plan: "FREE" });
    await prismaTest.goal.create({ data: { userId: me.id, kind: "CUSTOM", title: "Voyages", createdAt: new Date("2026-01-01") } });
    const extra = await prismaTest.goal.create({ data: { userId: me.id, kind: "CUSTOM", title: "Cadeaux", createdAt: new Date("2026-02-01") } });
    await signIn(me);
    const res = await addSlot(json({ label: "A" }), idParams(extra.id));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "GOAL_READ_ONLY" });
  });
});
