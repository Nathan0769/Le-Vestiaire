import { describe, it, expect, vi, beforeEach } from "vitest";

const redisMock = vi.hoisted(() => {
  const pipe = { incr: vi.fn(), expire: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { pipe, redis: { pipeline: vi.fn(() => pipe), mget: vi.fn() } };
});
vi.mock("@/lib/redis", () => ({ redis: redisMock.redis }));

import { incrGoalCreated, incrSupporterOffer, requestPlatform, readGoalCounters, COUNTER_TTL_SECONDS } from "@/lib/goals/counters";

const december = new Date("2026-12-23T12:00:00Z");

describe("compteurs des objectifs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("garde les clés mensuelles 13 mois", () => {
    expect(COUNTER_TTL_SECONDS).toBe(34_128_000);
  });

  it("compte un objectif créé par type et par mois, avec expiration", async () => {
    await incrGoalCreated("FIFA_NATIONS", december);
    expect(redisMock.pipe.incr).toHaveBeenCalledWith("goals:created:FIFA_NATIONS:2026-12");
    expect(redisMock.pipe.expire).toHaveBeenCalledWith("goals:created:FIFA_NATIONS:2026-12", COUNTER_TTL_SECONDS);
  });

  it("compte une offre Supporter affichée par plateforme et par mois", async () => {
    await incrSupporterOffer("ios", december);
    expect(redisMock.pipe.incr).toHaveBeenCalledWith("goals:supporter_offer:ios:2026-12");
  });

  it("n'échoue jamais si Redis est indisponible", async () => {
    redisMock.redis.pipeline.mockImplementationOnce(() => {
      throw new Error("down");
    });
    await expect(incrGoalCreated("CUSTOM", december)).resolves.toBeUndefined();
  });

  it("reconnaît l'app iOS à ses en-têtes", () => {
    expect(requestPlatform(new Request("https://x", { headers: { "x-app-version": "1.9" } }))).toBe("ios");
    expect(requestPlatform(new Request("https://x", { headers: { origin: "levestiaire://app" } }))).toBe("ios");
    expect(requestPlatform(new Request("https://x"))).toBe("web");
  });

  it("lit les compteurs des derniers mois pour l'admin", async () => {
    redisMock.redis.mget.mockResolvedValue(Array(18).fill(null).map((_, i) => (i === 0 ? 4 : null)));
    const rows = await readGoalCounters(3, december);
    expect(rows.map((r) => r.month)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(rows[0].created.CHAMPIONS_BIG5).toBe(4);
    expect(rows[1].created.CHAMPIONS_BIG5).toBe(0);
  });
});
