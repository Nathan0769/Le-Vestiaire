import { describe, it, expect, vi, beforeEach } from "vitest";

const redisMock = vi.hoisted(() => {
  const pipe = { set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { pipe, redis: { mget: vi.fn(), pipeline: vi.fn(() => pipe) } };
});
const prismaMock = vi.hoisted(() => ({ club: { findMany: vi.fn() } }));

vi.mock("@/lib/redis", () => ({ redis: redisMock.redis }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import { loadCatalogAvailability } from "@/lib/goals/catalog-availability";

const lyonCached = { name: "Olympique Lyonnais", logoUrl: "l.png", leagueId: "ligue-1", seasons: ["2001-02"] };

describe("disponibilité du catalogue pour les objectifs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ne lit en base que les clubs absents du cache, puis les met en cache 6 h", async () => {
    redisMock.redis.mget.mockResolvedValue([lyonCached, null, null]);
    prismaMock.club.findMany.mockResolvedValue([
      { id: "juve", name: "Juventus", logoUrl: "j.png", leagueId: "serie-a", jerseys: [{ season: "2002-03" }] },
    ]);

    const { clubSeasons, clubs } = await loadCatalogAvailability(["lyon", "juve", "absent"]);

    expect(prismaMock.club.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["juve", "absent"] } } })
    );
    expect([...clubSeasons.get("lyon")!]).toEqual(["2001-02"]);
    expect([...clubSeasons.get("juve")!]).toEqual(["2002-03"]);
    expect(clubs.get("juve")).toEqual({ name: "Juventus", logoUrl: "j.png", leagueId: "serie-a" });
    expect(clubs.has("absent")).toBe(false);
    expect(redisMock.pipe.set).toHaveBeenCalledWith(
      "goals:catalog:v1:juve",
      { name: "Juventus", logoUrl: "j.png", leagueId: "serie-a", seasons: ["2002-03"] },
      { ex: 21600 }
    );
    // Un club inconnu est mis en cache aussi, pour ne pas le relire à chaque lecture.
    expect(redisMock.pipe.set).toHaveBeenCalledWith("goals:catalog:v1:absent", { missing: true }, { ex: 21600 });
  });

  it("ne touche pas la base quand tout est en cache", async () => {
    redisMock.redis.mget.mockResolvedValue([lyonCached, { missing: true }]);
    const { clubs } = await loadCatalogAvailability(["lyon", "absent"]);
    expect(prismaMock.club.findMany).not.toHaveBeenCalled();
    expect(clubs.has("absent")).toBe(false);
  });

  it("lit la base si Redis est indisponible", async () => {
    redisMock.redis.mget.mockRejectedValue(new Error("down"));
    redisMock.redis.pipeline.mockImplementationOnce(() => {
      throw new Error("down");
    });
    prismaMock.club.findMany.mockResolvedValue([
      { id: "lyon", name: "Olympique Lyonnais", logoUrl: "l.png", leagueId: "ligue-1", jerseys: [{ season: "2001-02" }] },
    ]);
    const { clubSeasons } = await loadCatalogAvailability(["lyon"]);
    expect(clubSeasons.has("lyon")).toBe(true);
  });
});
