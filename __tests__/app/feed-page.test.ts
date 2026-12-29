import { describe, it, expect, vi } from "vitest";

// La page de connexion lit `returnTo` : `?redirect=/feed` faisait perdre le retour.
const redirectTargets: unknown[] = [];
const capture = (target: unknown) => {
  redirectTargets.push(target);
  throw new Error("NEXT_REDIRECT");
};

vi.mock("next/navigation", () => ({ redirect: capture, notFound: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ redirect: capture }));
vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: async () => null }));
vi.mock("@/lib/feed/get-feed", () => ({ getFeedForUser: vi.fn() }));
vi.mock("@/lib/feed/enrich-posts", () => ({ enrichPostsForFeed: vi.fn() }));
vi.mock("@/components/feed/feed-timeline", () => ({ FeedTimeline: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: vi.fn() }));

describe("FeedPage sans session", () => {
  it("renvoie vers la connexion avec returnTo=/feed, dans la langue affichée", async () => {
    const { default: FeedPage } = await import("@/app/[locale]/feed/page");
    await expect(FeedPage({ params: Promise.resolve({ locale: "en" }) })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectTargets).toEqual([{ href: "/auth/login?returnTo=%2Ffeed", locale: "en" }]);
  });
});
