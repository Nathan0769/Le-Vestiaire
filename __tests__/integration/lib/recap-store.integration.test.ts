import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { loadRecapCutouts } from "@/lib/recap/cutouts";
import { loadRecapMembers } from "@/lib/recap/load";
import { getRecap } from "@/lib/recap/store";
import { recapDataSchema } from "@/lib/recap/schema";
import type { RecapScreen } from "@/types/recap";
import "@/__tests__/setup.integration";

// Taux fixes : pas de lecture Redis ni d'appel réseau.
vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));

const DECEMBER = new Date("2026-12-20T12:00:00Z");
const JANUARY = new Date("2027-01-10T12:00:00Z");
const FEBRUARY = new Date("2027-02-02T12:00:00Z");
const IN_2025 = new Date("2025-06-01T12:00:00Z");
const IN_2026 = new Date("2026-06-01T12:00:00Z");
const IN_2027 = new Date("2027-01-05T12:00:00Z");
const INTERNAL = { additions: { "1": 5 }, profiledMembers: 0, profiles: {} };

let user: User;
let clubId: string;

async function addItems(createdAt: Date, n: number, overrides: object = {}) {
  for (let i = 0; i < n; i++) {
    const jersey = await createTestJersey(clubId, { variant: 100 + Math.floor(Math.random() * 1e8) });
    await prismaTest.userJersey.create({
      data: { userId: user.id, jerseyId: jersey.id, condition: "GOOD", createdAt, ...overrides },
    });
  }
}

const createSummary = () =>
  prismaTest.yearRecapSummary.create({ data: { year: 2026, publicData: {}, internal: INTERNAL } });
const rows = () => prismaTest.yearRecap.findMany({ where: { userId: user.id } });
const open = (now = JANUARY, canPreview = false) => getRecap({ userId: user.id, now, canPreview });

async function openReady(now = JANUARY, canPreview = false) {
  const result = await open(now, canPreview);
  if (result.status !== "READY") throw new Error(`Récap non disponible : ${result.status}`);
  return result;
}
const countOf = (result: Awaited<ReturnType<typeof openReady>>) =>
  (result.data.screens.find((s) => s.type === "count") as Extract<RecapScreen, { type: "count" }>).count;

async function shareRecap() {
  const [recap] = await rows();
  await prismaTest.recapShare.create({
    data: { id: "AbCdEf123456", recapId: recap.id, showUsername: true, showPlayer: true },
  });
}

beforeEach(async () => {
  user = await createTestUser();
  const league = await createTestLeague();
  clubId = (await createTestClub(league.id)).id;
});

// Ces tables ne dépendent pas d'un compte : cleanDatabase ne les vide pas.
afterEach(async () => {
  await prismaTest.yearRecapSummary.deleteMany();
});

describe("type de récap", () => {
  beforeEach(createSummary);

  it("ancien membre, maillots de 2025 seulement : LOCKER", async () => {
    await addItems(IN_2025, 2);
    expect((await openReady()).data.kind).toBe("LOCKER");
  });

  it("premier maillot ajouté en janvier 2027 : LOCKER", async () => {
    await addItems(IN_2027, 1);
    expect((await openReady()).data.kind).toBe("LOCKER");
  });

  it("ajouts en 2026 puis 2027 : SEASON, sans ceux de 2027", async () => {
    await addItems(IN_2026, 2);
    await addItems(IN_2027, 3);
    const result = await openReady();
    expect([result.data.kind, countOf(result)]).toEqual(["SEASON", 2]);
    // La collection du calcul s'arrête aussi au 31 décembre, pas seulement le nombre d'ajouts
    expect((await rows())[0].jerseyCount).toBe(2);
  });

  it("compte sans maillot : EMPTY, rien n'est écrit", async () => {
    expect((await open()).status).toBe("EMPTY");
    expect(await rows()).toHaveLength(0);
  });

  it("compte banni : EMPTY", async () => {
    await addItems(IN_2026, 1);
    await prismaTest.user.update({ where: { id: user.id }, data: { banned: true } });
    expect((await open()).status).toBe("EMPTY");
  });
});

describe("écriture", () => {
  it("enregistre un récap valide et relisible", async () => {
    await createSummary();
    await addItems(IN_2026, 3, { playerName: "Test", playerNumber: 10, purchasePrice: 50 });
    await openReady();
    const [row] = await rows();
    expect(recapDataSchema.safeParse(row.data).error).toBeUndefined();
    expect([row.year, row.kind, row.jerseyCount]).toEqual([2026, "SEASON", 3]);
  });

  it("deux ouvertures simultanées donnent une seule ligne et le même récap", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    const results = await Promise.all([openReady(), openReady(), openReady()]);
    expect(await rows()).toHaveLength(1);
    expect(new Set(results.map((r) => r.recapId)).size).toBe(1);
  });

  it("ne modifie jamais la référence figée", async () => {
    await createSummary();
    const before = await prismaTest.yearRecapSummary.findUnique({ where: { year: 2026 } });
    await addItems(IN_2027, 4);
    await openReady();
    expect(await prismaTest.yearRecapSummary.findUnique({ where: { year: 2026 } })).toEqual(before);
  });

  it("attend la référence figée : NOT_READY, rien n'est écrit", async () => {
    await addItems(IN_2026, 1);
    expect((await open()).status).toBe("NOT_READY");
    expect(await rows()).toHaveLength(0);
  });

  it("supprime le récap et son lien avec le compte", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    await openReady();
    await shareRecap();
    await prismaTest.user.delete({ where: { id: user.id } });
    expect([await prismaTest.yearRecap.count(), await prismaTest.recapShare.count()]).toEqual([0, 0]);
  });
});

describe("récap déjà calculé", () => {
  beforeEach(createSummary);

  it("SEASON ne change plus après un ajout", async () => {
    await addItems(IN_2026, 1);
    const first = await openReady();
    await addItems(IN_2027, 2);
    expect((await openReady()).data).toEqual(first.data);
  });

  it("SEASON ne change plus si le membre supprime tout", async () => {
    await addItems(IN_2026, 1);
    const first = await openReady();
    await prismaTest.userJersey.deleteMany({ where: { userId: user.id } });
    expect((await openReady()).data).toEqual(first.data);
  });

  it("LOCKER suit la collection, sur la même ligne", async () => {
    await addItems(IN_2025, 1);
    const first = await openReady();
    await addItems(IN_2027, 2);
    const second = await openReady();
    expect([second.recapId, countOf(second)]).toEqual([first.recapId, 3]);
    expect((await rows())[0].jerseyCount).toBe(3);
  });

  it("LOCKER n'est pas recalculé si le nombre de maillots est le même", async () => {
    await addItems(IN_2025, 1);
    await openReady();
    const [before] = await rows();
    await openReady();
    expect((await rows())[0].computedAt).toEqual(before.computedAt);
  });

  it("LOCKER partagé ne change plus", async () => {
    await addItems(IN_2025, 1);
    const first = await openReady();
    await shareRecap();
    await addItems(IN_2027, 2);
    const second = await openReady();
    expect(second.data).toEqual(first.data);
    expect(second.share?.id).toBe("AbCdEf123456");
  });
});

describe("dates et aperçu", () => {
  it("caché avant l'ouverture, rien n'est écrit", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    expect((await open(DECEMBER)).status).toBe("HIDDEN");
    expect(await rows()).toHaveLength(0);
  });

  it("aperçu calculé sans référence figée, jamais écrit", async () => {
    await addItems(IN_2026, 2);
    const result = await openReady(DECEMBER, true);
    expect([countOf(result), result.recapId, await rows()]).toEqual([2, null, []]);
  });

  it("aperçu : top % calculé en direct, sans les admins ni les bannis", async () => {
    await addItems(IN_2026, 3);
    const others = [
      ...(await Promise.all([1, 2, 3].map(() => createTestUser()))).map((u) => ({ id: u.id, n: 1 })),
      { id: (await createTestUser({ role: "admin" })).id, n: 10 },
      { id: (await createTestUser({ banned: true })).id, n: 10 },
    ];
    for (const { id, n } of others) {
      for (let i = 0; i < n; i++) {
        const jersey = await createTestJersey(clubId, { variant: 100 + Math.floor(Math.random() * 1e8) });
        await prismaTest.userJersey.create({ data: { userId: id, jerseyId: jersey.id, condition: "GOOD", createdAt: IN_2026 } });
      }
    }
    const result = await openReady(DECEMBER, true);
    const count = result.data.screens.find((s) => s.type === "count") as Extract<RecapScreen, { type: "count" }>;
    // 4 membres comptés (lui + 3), lui seul à 3 ajouts : top 25 %. Avec l'admin ou le banni : 40 %.
    expect(count.topPercent).toBe(25);
  });

  it("l'aperçu montre le récap déjà figé s'il existe", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    const { recapId } = await openReady();
    await addItems(IN_2026, 1);
    const preview = await openReady(new Date("2027-01-02T12:00:00Z"), true);
    expect([preview.recapId, countOf(preview)]).toEqual([recapId, 1]);
  });

  it("caché après la fermeture, même avec l'aperçu", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    expect((await open(FEBRUARY, true)).status).toBe("HIDDEN");
  });
});

describe("chargement", () => {
  it("ne charge ni note, ni photo, ni réservation", async () => {
    await addItems(IN_2026, 1, { notes: "note privée", userPhotoUrls: ["photo-privee.jpg"] });
    expect(JSON.stringify(await loadRecapMembers([user.id]))).not.toMatch(/note privée|photo-privee|reservation/);
  });

  it("donne le détourage des seuls maillots de la liste", async () => {
    await addItems(IN_2026, 2);
    const [first, second] = await prismaTest.userJersey.findMany({ where: { userId: user.id }, orderBy: { jerseyId: "asc" } });
    const cutouts = { base: "https://static.test.r2.dev", ids: new Set([first.jerseyId]) };
    const [member] = await loadRecapMembers([user.id], cutouts);
    const byId = new Map(member.items.map((i) => [i.jersey.jerseyId, i.jersey.cutoutUrl]));
    expect(byId.get(first.jerseyId)).toBe(`https://static.test.r2.dev/recap/2026/cutouts/${first.jerseyId}.webp`);
    expect(byId.get(second.jerseyId)).toBeNull();
  });

  it("calcule le récap avec la liste des détourages", async () => {
    await createSummary();
    await addItems(IN_2026, 1);
    await openReady();
    expect(loadRecapCutouts).toHaveBeenCalled();
  });

  it("charge plus d'un lot sans perdre ni doubler de membre", async () => {
    const ids = [user.id];
    for (let i = 0; i < 55; i++) {
      ids.push((await createTestUser({ email: `lot-${i}@example.com`, username: `lot-${i}` })).id);
    }
    const loaded = (await loadRecapMembers([...ids, user.id])).map((m) => m.userId);
    expect(loaded.sort()).toEqual(ids.sort());
  });
});
