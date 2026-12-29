import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@prisma/client";
import { cleanDatabase, prismaTest } from "@/__tests__/helpers/db";
import { createTestUser } from "@/__tests__/helpers/fixtures";
import "@/__tests__/setup.integration";

/**
 * Blocage (dans un sens ou dans l'autre) : même règle que les écrans d'objectifs.
 * Les écrans web répondent « introuvable », les routes appelées par l'app 403 ACCESS_BLOCKED.
 */

// Les écrans appellent getTranslations("Espace") : le texte n'importe pas ici, seule la réponse compte.
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => Object.assign((key: string) => key, { has: () => true, raw: (key: string) => key })),
  getLocale: vi.fn(async () => "fr"),
}));
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn(({ href }: { href: string }) => {
    throw new Error(`NEXT_REDIRECT ${href}`);
  }),
}));
vi.mock("@/lib/rate-limit", () => ({
  standardRateLimit: {},
  generousRateLimit: {},
  moderateRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test-identifier"),
  checkRateLimit: vi.fn().mockResolvedValue({ success: true, limit: 100, remaining: 99, reset: 0 }),
}));

import { PublicCollectionScreen } from "@/components/users/public-collection-screen";
import { PublicAchievementsScreen } from "@/components/users/public-achievements-screen";
import { PublicWishlistScreen } from "@/components/users/public-wishlist-screen";
import { GET as getCollection } from "@/app/api/users/[username]/collection/route";
import { GET as getAchievements } from "@/app/api/users/[username]/achievements/route";
import { GET as getWishlist } from "@/app/api/users/[username]/wishlist/route";

async function signIn(user: User) {
  const { getCurrentUser } = await import("@/lib/get-current-user");
  vi.mocked(getCurrentUser).mockResolvedValue(user as never);
}

/** Le propriétaire a bloqué le visiteur ; `reverse` : c'est le visiteur qui a bloqué. */
async function blockedPair(reverse = false) {
  const owner = await createTestUser({ username: `owner${Date.now()}` });
  const viewer = await createTestUser();
  await prismaTest.block.create({
    data: reverse ? { blockerId: viewer.id, blockedId: owner.id } : { blockerId: owner.id, blockedId: viewer.id },
  });
  await signIn(viewer);
  return { owner, viewer };
}

const screenProps = (userId: string) => ({ userId, basePath: "/u/owner" });
const routeArgs = (username: string) =>
  [new Request("http://localhost"), { params: Promise.resolve({ username }) }] as const;

describe("profil d'un membre bloqué", () => {
  beforeEach(async () => {
    await cleanDatabase();
    vi.clearAllMocks();
  });

  it("collection publique : écran introuvable, route 403 ACCESS_BLOCKED", async () => {
    const { owner } = await blockedPair();
    await expect(PublicCollectionScreen(screenProps(owner.id))).rejects.toThrow("NEXT_NOT_FOUND");
    const res = await getCollection(...routeArgs(owner.username!));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ACCESS_BLOCKED");
  });

  it("succès : écran introuvable, route 403 ACCESS_BLOCKED", async () => {
    const { owner } = await blockedPair(true);
    await expect(PublicAchievementsScreen(screenProps(owner.id))).rejects.toThrow("NEXT_NOT_FOUND");
    const res = await getAchievements(...routeArgs(owner.username!));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ACCESS_BLOCKED");
  });

  it("wishlist : écran introuvable, route 403 ACCESS_BLOCKED", async () => {
    const { owner } = await blockedPair();
    await expect(PublicWishlistScreen(screenProps(owner.id))).rejects.toThrow("NEXT_NOT_FOUND");
    const res = await getWishlist(...routeArgs(owner.username!));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ACCESS_BLOCKED");
  });
});
