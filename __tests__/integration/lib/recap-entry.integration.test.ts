import { beforeEach, describe, expect, it } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { getRecapEntry } from "@/lib/recap/entry";
import "@/__tests__/setup.integration";

const BEFORE = new Date("2026-12-20T12:00:00Z");
const OPEN = new Date("2027-01-04T00:00:00+01:00");
const CLOSED = new Date("2027-02-01T00:00:00+01:00");
let jerseyId: string;

beforeEach(async () => {
  const club = await createTestClub((await createTestLeague()).id);
  jerseyId = (await createTestJersey(club.id)).id;
});

const add = (userId: string, createdAt: string) =>
  prismaTest.userJersey.create({ data: { userId, jerseyId, condition: "GOOD", createdAt: new Date(createdAt) } });

describe("getRecapEntry", () => {
  it("compte vide", async () => {
    expect(await getRecapEntry(await createTestUser(), OPEN)).toBe("EMPTY");
  });

  it("sans récap écrit : 31/12 à 23h59 = saison, 1er janvier = vestiaire", async () => {
    const user = await createTestUser();
    await add(user.id, "2027-01-01T00:00:00+01:00");
    expect(await getRecapEntry(user, OPEN)).toBe("LOCKER");
    await add(user.id, "2026-12-31T23:59:00+01:00");
    expect(await getRecapEntry(user, OPEN)).toBe("SEASON");
  });

  it("récap figé : son titre l'emporte, même si le maillot de 2026 a été supprimé", async () => {
    const user = await createTestUser();
    await add(user.id, "2025-05-01T12:00:00Z");
    await prismaTest.yearRecap.create({ data: { userId: user.id, year: 2026, kind: "SEASON", dataVersion: 1, data: {}, jerseyCount: 1 } });
    expect(await getRecapEntry(user, OPEN)).toBe("SEASON");
  });

  it("avant l'ouverture : rien, sauf aperçu admin ; après la fermeture : rien pour personne", async () => {
    const user = await createTestUser();
    const admin = await createTestUser({ email: "a@example.com", username: "adminrecap", role: "admin" });
    await add(user.id, "2026-05-01T12:00:00Z");
    await add(admin.id, "2026-05-01T12:00:00Z");
    expect(await getRecapEntry(user, BEFORE)).toBeNull();
    expect(await getRecapEntry(admin, BEFORE)).toBe("SEASON");
    expect(await getRecapEntry(user, CLOSED)).toBeNull();
    expect(await getRecapEntry(admin, CLOSED)).toBeNull();
  });
});
