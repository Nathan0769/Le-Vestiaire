import { describe, it, expect, vi } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestUser, createTestLeague, createTestClub, createTestJersey } from "@/__tests__/helpers/fixtures";
import "@/__tests__/setup.integration";

vi.mock("@/lib/redis", () => {
  const pipe = { set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { redis: { mget: vi.fn().mockResolvedValue([]), pipeline: vi.fn(() => pipe) } };
});

import { getChampionsGoalProgress, getFifaGoalProgress, getClubGoalComplete } from "@/lib/achievements/compute";

async function lyonCollector() {
  const league = await createTestLeague({ id: "ligue-1", name: "Ligue 1" });
  const lyon = await createTestClub(league.id, { id: "lyon", name: "Olympique Lyonnais" });
  const user = await createTestUser();
  for (const season of ["2001-02", "2010-11"]) {
    const j = await createTestJersey(lyon.id, { season });
    await prismaTest.userJersey.create({ data: { userId: user.id, jerseyId: j.id, condition: "GOOD" } });
  }
  return { user, lyon };
}

describe("progression des succès d'objectifs", () => {
  it("vaut 0 tant que l'objectif n'est pas suivi", async () => {
    const { user } = await lyonCollector();
    expect(await getChampionsGoalProgress(user.id)).toBe(0);
    expect(await getClubGoalComplete(user.id)).toBe(0);
  });

  it("compte les cases Champions remplies quand l'objectif est suivi", async () => {
    const { user } = await lyonCollector();
    await prismaTest.goal.create({ data: { userId: user.id, kind: "CHAMPIONS_BIG5" } });
    // Lyon champion de 2001-02 à 2007-08 : un maillot du club remplit ses 7 cases.
    expect(await getChampionsGoalProgress(user.id)).toBe(7);
    expect(await getFifaGoalProgress(user.id)).toBe(0);
  });

  it("vaut 1 dès qu'un club suivi a toutes ses cases présentes au catalogue", async () => {
    const { user, lyon } = await lyonCollector();
    await prismaTest.goal.create({ data: { userId: user.id, kind: "CLUB_SINCE_2000", clubId: lyon.id } });
    // Le catalogue n'a que 2001-02 et 2010-11 : les autres saisons sont « bientôt au catalogue ».
    expect(await getClubGoalComplete(user.id)).toBe(1);
    await createTestJersey(lyon.id, { season: "2015-16" });
    expect(await getClubGoalComplete(user.id)).toBe(0);
  });
});
