import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestUser } from "@/__tests__/helpers/fixtures";
import { GET } from "@/app/[locale]/bilan/2026/[id]/image/route";
import { generateMetadata } from "@/app/[locale]/bilan/2026/[id]/page";
import recapFixture from "@/contracts/fixtures/recap.json";
import { checkRateLimit, recapImageRateLimit } from "@/lib/rate-limit";
import { renderLinkImage } from "@/lib/recap/images/link-image";
import { RECAP_DATA_VERSION } from "@/lib/recap/schema";
import "@/__tests__/setup.integration";

vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn().mockResolvedValue(null) }));
// Remplacé par Next à la compilation, absent des tests.
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));
vi.mock("@/i18n/routing", () => ({ Link: "a", useRouter: vi.fn() }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("@/messages/fr.json")).default;
  return {
    getTranslations: async (options: { namespace: string }) =>
      createTranslator({ locale: "fr", messages, namespace: options.namespace as never }),
  };
});
vi.mock("@/lib/rate-limit", () => ({
  recapImageRateLimit: { name: "recap-image" },
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test"),
  checkRateLimit: vi.fn(),
}));
// Vrai rendu, observé : on lit exactement ce que l'image reçoit.
vi.mock("@/lib/recap/images/link-image", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/recap/images/link-image")>();
  return { ...actual, renderLinkImage: vi.fn(actual.renderLinkImage) };
});

const ID = "abcdefghijkl";
const PLAYER = "LACAZETTE";
let user: User;

const params = (id = ID) => ({ params: Promise.resolve({ locale: "fr", id }) });
const image = (id?: string) => GET(new Request("http://localhost/fr/bilan/2026/x/image"), params(id));

async function createShare(settings: { showUsername: boolean; showPlayer: boolean }) {
  const { kind, screens } = recapFixture.recap;
  const recap = await prismaTest.yearRecap.create({
    data: {
      userId: user.id, year: 2026, kind: kind as "SEASON", dataVersion: RECAP_DATA_VERSION, jerseyCount: 24,
      data: { version: RECAP_DATA_VERSION, kind, money: { currency: "EUR", rateToEur: 1 }, screens },
    },
  });
  await prismaTest.recapShare.create({ data: { id: ID, recapId: recap.id, ...settings } });
}

beforeEach(async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0 });
  vi.mocked(renderLinkImage).mockClear();
  user = await createTestUser();
});
afterEach(() => vi.unstubAllGlobals());

describe("image du lien partagé", () => {
  it("PNG 1200 x 630, jamais gardée en cache", async () => {
    await createShare({ showUsername: true, showPlayer: true });
    const response = await image();
    expect(response.headers.get("cache-control")).toContain("no-store");
    const meta = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 1200, 630]);
  });

  it("ne reçoit ni le pseudo ni le joueur quand ils sont masqués", async () => {
    await createShare({ showUsername: false, showPlayer: false });
    expect((await image()).status).toBe(200);
    const received = JSON.stringify(vi.mocked(renderLinkImage).mock.calls[0][0].recap);
    expect(JSON.stringify(recapFixture).toUpperCase()).toContain(PLAYER);
    expect(received.toUpperCase()).not.toContain(PLAYER);
    expect(received).not.toContain(user.username);
    expect(received).not.toContain('"wish"');
  });

  it("404 pour un lien inconnu, retiré, ou un compte devenu privé", async () => {
    expect((await image("inconnu00000")).status).toBe(404);
    await createShare({ showUsername: true, showPlayer: true });
    await prismaTest.user.update({ where: { id: user.id }, data: { isPrivate: true } });
    expect((await image()).status).toBe(404);
    await prismaTest.user.update({ where: { id: user.id }, data: { isPrivate: false } });
    await prismaTest.recapShare.update({ where: { id: ID }, data: { revokedAt: new Date() } });
    expect((await image()).status).toBe(404);
  });

  it("429 au-delà de la limite des images", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await image()).status).toBe(429);
    expect(vi.mocked(checkRateLimit).mock.lastCall?.[0]).toBe(recapImageRateLimit);
  });
});

describe("métadonnées du lien partagé", () => {
  it("jamais indexé, pseudo absent quand il est masqué", async () => {
    await createShare({ showUsername: false, showPlayer: true });
    const meta = await generateMetadata(params());
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(meta)).not.toContain(user.username);
  });

  it("titre neutre pour un lien inconnu", async () => {
    expect(await generateMetadata(params())).toEqual({ title: "Le Vestiaire Foot", robots: { index: false, follow: false } });
  });
});
