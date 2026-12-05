import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { GET } from "@/app/api/recap/2026/image/route";
import { getCurrentUser } from "@/lib/get-current-user";
import { checkRateLimit, recapImageRateLimit } from "@/lib/rate-limit";
import { loadRecapCutouts } from "@/lib/recap/cutouts";
import "@/__tests__/setup.integration";

vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  recapImageRateLimit: { name: "recap-image" },
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test"),
  checkRateLimit: vi.fn(),
}));

const URL_IMAGE = "http://localhost/api/recap/2026/image";
const MEMBER_PHOTO = "https://photos.test/photo-du-membre.jpg";
let user: User;
let fetched: string[];

const at = (date: string) => vi.setSystemTime(new Date(date));
const signIn = (who: User | null) => vi.mocked(getCurrentUser).mockResolvedValue(who as never);
const image = (query: string) => GET(new Request(`${URL_IMAGE}?${query}`, { headers: { "Accept-Language": "fr" } }));
const all = (screen: string, extra = "") => `screen=${screen}&showUsername=true&showPlayer=true${extra}`;

async function addJerseys(n: number, item: object = {}) {
  const league = await createTestLeague();
  const club = await createTestClub(league.id);
  for (let i = 0; i < n; i++) {
    const jersey = await createTestJersey(club.id, { variant: 100 + i });
    await prismaTest.userJersey.create({
      data: { userId: user.id, jerseyId: jersey.id, condition: "GOOD", createdAt: new Date("2026-06-01T12:00:00Z"), ...item },
    });
  }
}

async function expectError(query: string, status: number, code?: string) {
  const response = await image(query);
  expect(response.status).toBe(status);
  if (code) expect((await response.json()).code).toBe(code);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at("2027-01-10T12:00:00Z");
  fetched = [];
  // Aucune vraie requête : on note les adresses demandées.
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
    fetched.push(String(url));
    return new Response(null, { status: 404 });
  }));
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0 });
  user = await createTestUser();
  signIn(user);
  await prismaTest.yearRecapSummary.create({
    data: { year: 2026, publicData: {}, internal: { additions: { "1": 1 }, profiledMembers: 0, profiles: {} } },
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await prismaTest.yearRecapSummary.deleteMany();
});

describe("GET /api/recap/2026/image", () => {
  it("401 sans session", async () => {
    signIn(null);
    await expectError(all("intro"), 401);
  });

  it("429 avec le palier des images", async () => {
    await addJerseys(1);
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    await expectError(all("intro"), 429);
    expect(vi.mocked(checkRateLimit).mock.calls[0][0]).toBe(recapImageRateLimit);
  });

  it.each([
    ["un booléen yes", "screen=intro&showUsername=yes&showPlayer=true"],
    ["un écran inconnu", all("supporter")],
    ["un réglage manquant", "screen=intro&showUsername=true"],
    ["l'écran de valeur, retiré", all("value")],
    ["l'ancien réglage des montants", all("intro", "&showValue=true")],
    ["un paramètre inconnu", all("intro", "&userId=autre")],
  ])("400 pour %s", async (_, query) => {
    await addJerseys(1);
    await expectError(query, 400);
  });

  it("403 avant l'ouverture, sans aperçu", async () => {
    await addJerseys(1);
    at("2026-12-20T12:00:00Z");
    await expectError(all("intro"), 403, "RECAP_NOT_OPEN");
  });

  it("410 après la fermeture", async () => {
    await addJerseys(1);
    at("2027-02-02T12:00:00Z");
    await expectError(all("intro"), 410, "RECAP_CLOSED");
  });

  it("404 pour un compte sans maillot", async () => {
    await expectError(all("intro"), 404, "RECAP_EMPTY");
  });

  it("404 pour un écran absent du récap", async () => {
    await addJerseys(1);
    await expectError(all("wish"), 404, "RECAP_SCREEN_UNAVAILABLE");
  });

  it("404 pour le joueur quand il est masqué", async () => {
    await addJerseys(2, { playerName: "Lacazette", playerNumber: 10 });
    expect((await image(all("player"))).status).toBe(200);
    await expectError("screen=player&showUsername=true&showPlayer=false", 404, "RECAP_SCREEN_UNAVAILABLE");
  });

  it.each(["intro", "count", "final"])("rend %s en PNG 1080 x 1920, jamais gardé en cache", async (screen) => {
    await addJerseys(1);
    const response = await image(all(screen));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const meta = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 1080, 1920]);
  });

  it("ne télécharge que le détourage : ni la photo du membre, ni celle du catalogue", async () => {
    await addJerseys(1, { userPhotoUrls: [MEMBER_PHOTO] });
    const ids = (await prismaTest.jersey.findMany({ select: { id: true } })).map((j) => j.id);
    vi.mocked(loadRecapCutouts).mockResolvedValueOnce({ base: "https://static.test.r2.dev", ids: new Set(ids) });
    expect((await image(all("final"))).status).toBe(200);
    expect(fetched).toEqual([`https://static.test.r2.dev/recap/2026/cutouts/${ids[0]}.webp`]);
  });

  it("ne télécharge rien pour un maillot sans détourage (jamais de cadre blanc)", async () => {
    await addJerseys(1);
    expect((await image(all("final"))).status).toBe(200);
    expect(fetched).toEqual([]);
  });
});
