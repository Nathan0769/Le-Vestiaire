import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import type { JerseyType } from "@prisma/client";
import { GET } from "@/app/api/jerseys/route";
import { createTestClub, createTestJersey, createTestLeague } from "@/__tests__/helpers/fixtures";
import { findClubIdsByTokens } from "@/lib/club-search";
import "@/__tests__/setup.integration";

vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/club-search", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/club-search")>();
  return { ...actual, findClubIdsByTokens: vi.fn(actual.findClubIdsByTokens) };
});
vi.mock("@/lib/rate-limit", () => ({
  generousRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test-identifier"),
  checkRateLimit: vi.fn().mockResolvedValue({ success: true, limit: 60, remaining: 59, reset: 0 }),
}));

const TYPE_FR: Record<string, string> = { HOME: "Domicile", AWAY: "Extérieur", THIRD: "Third" };
const season = (y: number) => `${y}-${String(y + 1).slice(2)}`;

async function seedCatalog() {
  const league = await createTestLeague({ name: "Ligue test" });
  const clubs = {
    lyon: await createTestClub(league.id, { name: "Olympique Lyonnais", shortName: "OL" }),
    real: await createTestClub(league.id, { name: "Real Madrid", shortName: "RMA" }),
    juve: await createTestClub(league.id, { name: "Juventus", shortName: "JUV" }),
    arsenal: await createTestClub(league.id, { name: "Arsenal", shortName: "ARS" }),
    nimes: await createTestClub(league.id, { name: "Nîmes Olympique", shortName: "NIM" }),
  };
  const add = (club: { id: string; name: string }, y: number, type: JerseyType) =>
    createTestJersey(club.id, { name: `Maillot ${TYPE_FR[type]} ${club.name} ${season(y)}`, season: season(y), type });
  for (let y = 2004; y <= 2026; y++) for (const t of ["HOME", "AWAY", "THIRD"] as JerseyType[]) await add(clubs.lyon, y, t);
  for (const y of [2016, 2017, 2018]) await add(clubs.real, y, "HOME");
  await add(clubs.juve, 2019, "HOME");
  await add(clubs.arsenal, 2021, "THIRD");
  await add(clubs.arsenal, 2021, "HOME");
  await add(clubs.nimes, 2010, "HOME");
  return clubs;
}

async function search(params: string) {
  const res = await GET(new NextRequest(`http://localhost/api/jerseys?${params}`));
  return { status: res.status, body: await res.json() };
}
const names = (body: { jerseys: { name: string }[] }) => body.jerseys.map((j) => j.name);

describe("GET /api/jerseys : recherche multi-mots", () => {
  beforeEach(async () => {
    await seedCatalog();
  });

  it("« lyon 2008 » trouve les trois maillots de Lyon 2008-09", async () => {
    const { body } = await search("search=lyon%202008&limit=20");
    expect(names(body).sort()).toEqual([
      "Maillot Domicile Olympique Lyonnais 2008-09",
      "Maillot Extérieur Olympique Lyonnais 2008-09",
      "Maillot Third Olympique Lyonnais 2008-09",
    ]);
  });

  it("« lyon exterieur » ne renvoie que des extérieurs de Lyon", async () => {
    const { body } = await search("search=lyon%20exterieur&limit=100");
    expect(body.pagination.total).toBe(23);
    expect(body.jerseys.every((j: { type: string; clubId: string }) => j.type === "AWAY")).toBe(true);
  });

  it("trouve « real 2017 », « juve 2019 », « arsenal third » et « nimes »", async () => {
    expect(names((await search("search=real%202017")).body)).toEqual(["Maillot Domicile Real Madrid 2017-18"]);
    expect(names((await search("search=juve%202019")).body)).toEqual(["Maillot Domicile Juventus 2019-20"]);
    expect(names((await search("search=arsenal%20third")).body)).toEqual(["Maillot Third Arsenal 2021-22"]);
    expect(names((await search("search=nimes")).body)).toEqual(["Maillot Domicile Nîmes Olympique 2010-11"]);
  });

  it("sort=recent : saisons récentes d'abord, domicile avant extérieur", async () => {
    const { body } = await search("search=lyon&sort=recent&limit=3");
    expect(names(body)).toEqual([
      "Maillot Domicile Olympique Lyonnais 2026-27",
      "Maillot Extérieur Olympique Lyonnais 2026-27",
      "Maillot Third Olympique Lyonnais 2026-27",
    ]);
  });

  it("sans sort : tri par nom, comme avant", async () => {
    const { body } = await search("search=lyon&limit=2");
    expect(names(body)).toEqual([
      "Maillot Domicile Olympique Lyonnais 2004-05",
      "Maillot Domicile Olympique Lyonnais 2005-06",
    ]);
  });

  it("recherche de 200 caractères : tronquée, jamais refusée", async () => {
    const { status } = await search(`search=${"lyon ".repeat(40)}`);
    expect(status).toBe(200);
  });

  it("sort inconnu : 400, comme tout paramètre invalide", async () => {
    expect((await search("search=lyon&sort=prix")).status).toBe(400);
  });

  it("garde le rate limiting : 429 quand la limite est atteinte", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: 0 });
    expect((await search("search=lyon")).status).toBe(429);
  });

  it("garde la forme de la réponse", async () => {
    const { body } = await search("search=lyon%202008");
    expect(Object.keys(body).sort()).toEqual(["jerseys", "pagination"]);
    expect(Object.keys(body.pagination).sort()).toEqual(["hasMore", "limit", "page", "total"]);
    expect(body.jerseys[0].club.league).toBeDefined();
  });

  it("une seule recherche de clubs pour tous les mots", async () => {
    vi.mocked(findClubIdsByTokens).mockClear();
    await search("search=olympique%20lyonnais%20domicile%202008");
    expect(findClubIdsByTokens).toHaveBeenCalledTimes(1);
    expect(findClubIdsByTokens).toHaveBeenCalledWith(["olympique", "lyonnais", "domicile", "2008"]);
  });
});

describe("findClubIdsByTokens", () => {
  it("renvoie les clubs de chaque mot, sans accents", async () => {
    const clubs = await seedCatalog();
    const [nimes, real, rien] = await findClubIdsByTokens(["nimes", "real", "zzz"]);
    expect(nimes).toEqual([clubs.nimes.id]);
    expect(real).toEqual([clubs.real.id]);
    expect(rien).toEqual([]);
  });

  it("liste vide ou mots sans lettre : rien, sans erreur", async () => {
    expect(await findClubIdsByTokens([])).toEqual([]);
    expect(await findClubIdsByTokens(["--"])).toEqual([[]]);
  });
});
