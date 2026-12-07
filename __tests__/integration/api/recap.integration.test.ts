import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { GET } from "@/app/api/recap/2026/route";
import { DELETE, POST } from "@/app/api/recap/2026/share/route";
import { getCurrentUser } from "@/lib/get-current-user";
import { checkRateLimit } from "@/lib/rate-limit";
import { recapResponseSchema } from "@/lib/recap/schema";
import { getOwnShare, getPublicRecap, revokeShare } from "@/lib/recap/share";
import "@/__tests__/setup.integration";

vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));
// Vrais appels, observés : avant l'ouverture, aucune table du récap n'est lue.
vi.mock("@/lib/recap/share", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/recap/share")>();
  return { ...actual, getOwnShare: vi.fn(actual.getOwnShare), revokeShare: vi.fn(actual.revokeShare) };
});
vi.mock("@/lib/rate-limit", () => ({
  standardRateLimit: {},
  moderateRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test"),
  checkRateLimit: vi.fn(),
}));

const DECEMBER = "2026-12-20T12:00:00Z";
const JANUARY_2 = "2027-01-02T12:00:00Z";
const JANUARY = "2027-01-10T12:00:00Z";
const FEBRUARY = "2027-02-02T12:00:00Z";
const URL_RECAP = "http://localhost/api/recap/2026";
const ALL = { showUsername: true, showPlayer: true };

let user: User;

// Seule la date est simulée : Prisma a besoin des vrais minuteurs.
const at = (date: string) => vi.setSystemTime(new Date(date));
const signIn = (who: User | null) => vi.mocked(getCurrentUser).mockResolvedValue(who as never);

async function addJersey(owner: User, createdAt = new Date("2026-06-01T12:00:00Z")) {
  const league = await createTestLeague();
  const club = await createTestClub(league.id);
  const jersey = await createTestJersey(club.id);
  await prismaTest.userJersey.create({
    data: { userId: owner.id, jerseyId: jersey.id, condition: "GOOD", createdAt },
  });
}

const get = (query = "", locale = "fr") =>
  GET(new Request(URL_RECAP + query, { headers: { "Accept-Language": locale } }));
const post = (body: unknown) =>
  POST(new Request(`${URL_RECAP}/share`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

async function share(options: object = ALL) {
  const response = await post(options);
  expect(response.status).toBe(200);
  return (await response.json()).share as { id: string; url: string; showPlayer: boolean };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(JANUARY);
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0 });
  user = await createTestUser();
  signIn(user);
  await prismaTest.yearRecapSummary.create({
    data: { year: 2026, publicData: {}, internal: { additions: { "1": 1 }, profiledMembers: 0, profiles: {} } },
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await prismaTest.yearRecapSummary.deleteMany();
});

describe("GET /api/recap/2026", () => {
  it("401 sans session", async () => {
    signIn(null);
    expect((await get()).status).toBe(401);
  });

  it("429 au-delà de la limite, sans rien calculer", async () => {
    await addJersey(user);
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await get()).status).toBe(429);
    expect(await prismaTest.yearRecap.count()).toBe(0);
  });

  it.each([
    [DECEMBER, "BEFORE", false],
    [JANUARY, "OPEN", true],
    [FEBRUARY, "CLOSED", false],
  ])("le %s : phase %s", async (date, phase, hasRecap) => {
    await addJersey(user);
    at(date);
    const response = await get();
    const body = await response.json();
    expect([response.status, body.phase, body.recap !== null]).toEqual([200, phase, hasRecap]);
    expect(recapResponseSchema.safeParse(body).error).toBeUndefined();
  });

  it("compte sans maillot : 200 sans récap", async () => {
    expect(await (await get()).json()).toMatchObject({ phase: "OPEN", recap: null, share: null });
  });

  it("503 RECAP_NOT_READY sans référence figée", async () => {
    await addJersey(user);
    await prismaTest.yearRecapSummary.deleteMany();
    const response = await get();
    expect([response.status, (await response.json()).code]).toEqual([503, "RECAP_NOT_READY"]);
  });

  it("aperçu d'un admin avant l'ouverture : phase BEFORE, rien n'est écrit", async () => {
    const admin = await prismaTest.user.update({ where: { id: user.id }, data: { role: "admin" } });
    signIn(admin);
    await addJersey(admin);
    at(DECEMBER);
    const body = await (await get()).json();
    expect([body.phase, body.recap !== null, await prismaTest.yearRecap.count()]).toEqual(["BEFORE", true, 0]);
  });

  it("aperçu du compte de test d'Apple", async () => {
    vi.stubEnv("RECAP_PREVIEW_USER_IDS", `autre, ${user.id}`);
    await addJersey(user);
    at(DECEMBER);
    expect((await (await get()).json()).recap).not.toBeNull();
  });

  it("le rôle vient de la base, pas de la session", async () => {
    signIn({ ...user, role: "admin" });
    await addJersey(user);
    at(DECEMBER);
    expect((await (await get()).json()).recap).toBeNull();
  });

  it("ignore un userId dans l'URL", async () => {
    const other = await createTestUser({ email: "autre@example.com", username: "autre-membre" });
    await addJersey(other);
    expect((await (await get(`?userId=${other.id}`)).json()).recap).toBeNull();
  });

  it("suit un changement de pseudo", async () => {
    await addJersey(user);
    await get();
    await prismaTest.user.update({ where: { id: user.id }, data: { username: "nouveau-pseudo" } });
    expect((await (await get()).json()).recap.username).toBe("nouveau-pseudo");
  });

  it("reconnaît un Supporter", async () => {
    await prismaTest.user.update({ where: { id: user.id }, data: { plan: "PRO" } });
    expect((await (await get()).json()).isSupporter).toBe(true);
  });

  it("n'est jamais mis en cache", async () => {
    expect((await get()).headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("avant l'ouverture, un membre ne lit aucune table du récap", async () => {
    await addJersey(user);
    at(DECEMBER);
    vi.mocked(getOwnShare).mockClear();
    const body = await (await get()).json();
    expect([body.recap, body.share]).toEqual([null, null]);
    expect(getOwnShare).not.toHaveBeenCalled();
  });

  it("garde le lien visible après la fermeture, pour pouvoir le retirer", async () => {
    await addJersey(user);
    const { id } = await share();
    at(FEBRUARY);
    const body = await (await get("", "de")).json();
    expect([body.recap, body.share.id, body.share.url.includes("/de/bilan/2026/")]).toEqual([null, id, true]);
  });
});

describe("POST /api/recap/2026/share", () => {
  it("401 sans session", async () => {
    signIn(null);
    expect((await post(ALL)).status).toBe(401);
  });

  it("429 au-delà de la limite", async () => {
    await addJersey(user);
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await post(ALL)).status).toBe(429);
    expect(await prismaTest.recapShare.count()).toBe(0);
  });

  it.each([
    ["réglage manquant", { showUsername: true }],
    ["texte au lieu d'un booléen", { ...ALL, showPlayer: "false" }],
    ["l'ancien réglage des montants", { ...ALL, showValue: false }],
    ["champ en trop", { ...ALL, userId: "autre" }],
    ["JSON illisible", "{"],
  ])("400 : %s", async (_label, body) => {
    await addJersey(user);
    expect((await post(body)).status).toBe(400);
    expect(await prismaTest.recapShare.count()).toBe(0);
  });

  it.each([
    [DECEMBER, 403, "RECAP_NOT_OPEN"],
    [FEBRUARY, 410, "RECAP_CLOSED"],
  ])("le %s : %i %s", async (date, status, code) => {
    await addJersey(user);
    at(date);
    const response = await post(ALL);
    expect([response.status, (await response.json()).code]).toEqual([status, code]);
  });

  it("404 RECAP_EMPTY sans maillot", async () => {
    const response = await post(ALL);
    expect([response.status, (await response.json()).code]).toEqual([404, "RECAP_EMPTY"]);
  });

  it("403 RECAP_SHARE_PRIVATE pour un compte privé", async () => {
    await addJersey(user);
    await prismaTest.user.update({ where: { id: user.id }, data: { isPrivate: true } });
    const response = await post(ALL);
    expect([response.status, (await response.json()).code]).toEqual([403, "RECAP_SHARE_PRIVATE"]);
    expect(await prismaTest.recapShare.count()).toBe(0);
  });

  it("un second partage garde l'adresse et change les réglages", async () => {
    await addJersey(user);
    const first = await share();
    const second = await share({ ...ALL, showPlayer: false });
    expect([second.id, second.showPlayer]).toEqual([first.id, false]);
  });

  it("deux partages simultanés donnent un seul lien", async () => {
    await addJersey(user);
    await get();
    const links = await Promise.all([share(), share(), share()]);
    expect(new Set(links.map((l) => l.id)).size).toBe(1);
    expect(await prismaTest.recapShare.count()).toBe(1);
  });

  it("après un retrait, crée une nouvelle adresse et l'ancienne reste morte", async () => {
    await addJersey(user);
    const first = await share();
    await DELETE();
    const second = await share();
    expect(second.id).not.toBe(first.id);
    expect(await getPublicRecap(first.id, null)).toBeNull();
    expect(await getPublicRecap(second.id, null)).not.toBeNull();
  });

  it("un admin peut tester le lien avant l'ouverture, une fois le récap figé", async () => {
    await addJersey(user);
    await get();
    await prismaTest.user.update({ where: { id: user.id }, data: { role: "admin" } });
    at(JANUARY_2);
    expect((await share()).id).toHaveLength(12);
  });

  it("pas de lien pour un aperçu qui n'est pas encore figé", async () => {
    await addJersey(user);
    await prismaTest.user.update({ where: { id: user.id }, data: { role: "admin" } });
    at(DECEMBER);
    const response = await post(ALL);
    expect([response.status, (await response.json()).code]).toEqual([503, "RECAP_NOT_READY"]);
    expect(await prismaTest.yearRecap.count()).toBe(0);
  });
});

describe("DELETE /api/recap/2026/share", () => {
  it("401 sans session", async () => {
    signIn(null);
    expect((await DELETE()).status).toBe(401);
  });

  it("429 au-delà de la limite", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await DELETE()).status).toBe(429);
  });

  it("retire le lien, même après la fermeture", async () => {
    await addJersey(user);
    const { id } = await share();
    at(FEBRUARY);
    expect((await DELETE()).status).toBe(204);
    expect(await getPublicRecap(id, null)).toBeNull();
  });

  it("avant l'ouverture, ne touche pas à la base : aucun lien ne peut encore exister", async () => {
    at(DECEMBER);
    vi.mocked(revokeShare).mockClear();
    expect((await DELETE()).status).toBe(204);
    expect(revokeShare).not.toHaveBeenCalled();
  });

  it("peut être répété sans erreur", async () => {
    expect((await DELETE()).status).toBe(204);
  });

  it("ne retire pas le lien d'un autre membre", async () => {
    await addJersey(user);
    const { id } = await share();
    signIn(await createTestUser({ email: "autre@example.com", username: "autre-membre" }));
    await DELETE();
    expect(await getPublicRecap(id, null)).not.toBeNull();
  });
});

describe("lecture publique", () => {
  beforeEach(() => addJersey(user));

  it.each([
    ["privé", { isPrivate: true }],
    ["banni", { banned: true }],
  ])("compte devenu %s : introuvable", async (_label, change) => {
    const { id } = await share();
    await prismaTest.user.update({ where: { id: user.id }, data: change });
    expect(await getPublicRecap(id, null)).toBeNull();
  });

  it("redevient visible quand le compte n'est plus privé", async () => {
    const { id } = await share();
    await prismaTest.user.update({ where: { id: user.id }, data: { isPrivate: true } });
    await prismaTest.user.update({ where: { id: user.id }, data: { isPrivate: false } });
    expect(await getPublicRecap(id, null)).not.toBeNull();
  });

  it.each(["", "court", "a".repeat(13), "AbCdEf12345/", "AbCdEf12345%"])("adresse invalide %j : introuvable", async (id) => {
    expect(await getPublicRecap(id, null)).toBeNull();
  });

  it("reste en ligne après le 31 janvier", async () => {
    const { id } = await share();
    at(FEBRUARY);
    expect(await getPublicRecap(id, null)).not.toBeNull();
  });

  it("ne contient ni id, ni e-mail, ni pseudo masqué", async () => {
    const { id } = await share({ ...ALL, showUsername: false });
    const text = JSON.stringify(await getPublicRecap(id, null));
    for (const secret of [user.id, user.email, user.username]) expect(text).not.toContain(secret);
  });

  it("reconnaît seulement son propriétaire", async () => {
    const { id } = await share();
    const seenBy = async (viewerId: string | null) => (await getPublicRecap(id, viewerId))?.viewerIsOwner;
    expect([await seenBy(user.id), await seenBy("autre"), await seenBy(null)]).toEqual([true, false, false]);
  });
});
