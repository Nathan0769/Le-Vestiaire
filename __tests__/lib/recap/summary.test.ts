import { describe, expect, it } from "vitest";
import { makeItem, makeJersey, makeNeutral } from "@/__tests__/helpers/recap-factories";
import { recapPublicSummarySchema } from "@/lib/recap/schema";
import { buildSummary, type SummaryInput } from "@/lib/recap/summary";
import type { RecapItem, RecapMember } from "@/lib/recap/types";
import { SEASON_END, SEASON_START } from "@/lib/recap/window";

// 31/12 à 23h59 et 1/01 à 0h00, heure de Paris.
const LAST_MINUTE = new Date("2026-12-31T23:59:00+01:00");
const NEW_YEAR = new Date("2027-01-01T00:00:00+01:00");

const member = (userId: string, items: RecapItem[]): RecapMember => ({
  userId, currency: null, favoriteClubId: null, items, wishes: [],
});

const input = (overrides: Partial<SummaryInput> = {}): SummaryInput => ({
  members: [],
  ratings: [],
  countries: new Map([["ligue-1", "France"]]),
  marketBase: new Map(),
  marketConfidence: new Map(),
  ...overrides,
});

/** `n` membres qui possèdent chacun les maillots `ids`. */
const owners = (n: number, ids: string[], item: Partial<RecapItem> = {}) =>
  Array.from({ length: n }, (_, i) =>
    member(`m${i}`, ids.map((jerseyId) => makeItem({ ...item, jersey: makeJersey({ jerseyId }) })))
  );

const ratingsOf = (jerseyId: string, values: number[], dates: { createdAt?: Date; updatedAt?: Date } = {}) =>
  values.map((rating, i) => ({
    userId: `r${i}`,
    rating,
    createdAt: new Date("2026-05-01T00:00:00Z"),
    updatedAt: new Date("2026-05-01T00:00:00Z"),
    jersey: makeJersey({ jerseyId }),
    ...dates,
  }));

const ABC = ["a", "b", "c"];

describe("maillots les plus ajoutés", () => {
  it("5 membres : affichés", () => {
    const { publicData } = buildSummary(input({ members: owners(5, ABC) }));
    expect(publicData.mostAdded?.map((l) => [l.jersey.jerseyId, l.members])).toEqual([["a", 5], ["b", 5], ["c", 5]]);
  });

  it("4 membres : masqués", () => {
    expect(buildSummary(input({ members: owners(4, ABC) })).publicData.mostAdded).toBeNull();
  });

  it("un classement de 2 lignes est masqué", () => {
    expect(buildSummary(input({ members: owners(5, ["a", "b"]) })).publicData.mostAdded).toBeNull();
  });

  it("plusieurs exemplaires d'un même membre comptent une fois", () => {
    const members = owners(4, ABC);
    members[0].items.push(makeItem({ jersey: makeJersey({ jerseyId: "a" }) }));
    expect(buildSummary(input({ members })).publicData.mostAdded).toBeNull();
  });
});

describe("bornes de l'année, heure de Paris", () => {
  const withFifth = (createdAt: Date) => {
    const members = owners(5, ABC);
    for (const item of members[4].items) item.createdAt = createdAt;
    return buildSummary(input({ members }));
  };

  it("un maillot ajouté le 31/12 à 23h59 compte", () => {
    const { publicData, internal } = withFifth(LAST_MINUTE);
    expect(publicData.mostAdded).toHaveLength(3);
    expect(publicData.totals).toEqual({ jerseys: 15, countries: 1 });
    expect(internal.additions).toEqual({ "3": 5 });
  });

  it("un maillot ajouté le 1er janvier à 0h00 ne compte nulle part", () => {
    const { publicData, internal } = withFifth(NEW_YEAR);
    expect([publicData.mostAdded, publicData.topClubs, publicData.totals]).toEqual([null, null, null]);
    expect(internal).toMatchObject({ additions: { "3": 4 }, profiledMembers: 4 });
  });

  it("un maillot de 2025 compte dans le profil, pas dans les ajouts", () => {
    const { internal } = buildSummary(input({ members: owners(1, ABC, { createdAt: new Date(SEASON_START.getTime() - 1) }) }));
    expect(internal).toMatchObject({ additions: {}, profiledMembers: 1 });
  });
});

describe("maillots les mieux notés", () => {
  const rated = (values: number[], dates = {}) =>
    buildSummary(input({ ratings: ABC.flatMap((id) => ratingsOf(id, values, dates)) })).publicData.topRated;

  it("5 notes : affichés, avec la moyenne", () => {
    expect(rated([5, 5, 4, 4, 4])?.[0]).toMatchObject({ average: 4.4, ratings: 5 });
  });

  it("4 notes : masqués", () => expect(rated([5, 5, 5, 5])).toBeNull());

  it("une note de 2027 ou de 2025 est exclue", () => {
    expect(rated([5, 5, 5, 5, 5], { createdAt: NEW_YEAR, updatedAt: NEW_YEAR })).toBeNull();
    expect(rated([5, 5, 5, 5, 5], { createdAt: new Date("2025-06-01T00:00:00Z") })).toBeNull();
  });

  it("une note modifiée en 2027 est exclue", () => {
    expect(rated([5, 5, 5, 5, 5], { updatedAt: SEASON_END })).toBeNull();
  });

  it("à égalité de moyenne, le plus noté d'abord, puis un ordre stable", () => {
    const ratings = [...ratingsOf("c", [4, 4, 4, 4, 4]), ...ratingsOf("b", [4, 4, 4, 4, 4]), ...ratingsOf("a", [4, 4, 4, 4, 4, 4])];
    const ids = buildSummary(input({ ratings })).publicData.topRated?.map((l) => l.jersey.jerseyId);
    expect(ids).toEqual(["a", "b", "c"]);
  });
});

describe("plus fortes cotes", () => {
  const valued = (members: RecapMember[], confidence = "high") =>
    buildSummary(
      input({
        members,
        marketBase: new Map([["a", 80.4], ["b", 300], ["c", 120]]),
        marketConfidence: new Map(ABC.map((id) => [id, confidence])),
      })
    ).publicData.topValues;

  it("la plus forte d'abord, arrondie à l'euro", () => {
    expect(valued(owners(5, ABC))?.map((l) => [l.jersey.jerseyId, l.valueEur])).toEqual([["b", 300], ["c", 120], ["a", 80]]);
  });

  it("confiance faible, 4 possesseurs ou rééditions : masquées", () => {
    expect(valued(owners(5, ABC), "low")).toBeNull();
    expect(valued(owners(4, ABC))).toBeNull();
    expect(valued(owners(5, ABC, { version: "REISSUE" }))).toBeNull();
  });

  it("un maillot acheté avant 2026 compte, un maillot de 2027 non", () => {
    expect(valued(owners(5, ABC, { createdAt: new Date("2025-03-01T00:00:00Z") }))).toHaveLength(3);
    expect(valued(owners(5, ABC, { createdAt: NEW_YEAR }))).toBeNull();
  });
});

describe("clubs et pays", () => {
  it("un club demande 5 membres", () => {
    const clubs = (n: number) =>
      buildSummary(
        input({ members: Array.from({ length: n }, (_, i) => member(`m${i}`, ["x", "y", "z"].map((clubId) => makeItem({ clubId })))) })
      ).publicData.topClubs;
    expect(clubs(5)?.map((c) => [c.clubId, c.members])).toEqual([["x", 5], ["y", 5], ["z", 5]]);
    expect(clubs(4)).toBeNull();
  });
});

describe("référence des comparaisons", () => {
  it("compte les profils à partir de 3 maillots", () => {
    const { internal } = buildSummary(input({ members: [member("m1", makeNeutral(2)), member("m2", makeNeutral(3))] }));
    expect(internal).toEqual({ additions: { "2": 1, "3": 1 }, profiledMembers: 1, profiles: { allrounder: 1 } });
  });
});

describe("données publiques", () => {
  it("aucun membre, flocage ni référence interne", () => {
    const members = owners(5, ABC, { playerName: "NOM DU MEMBRE", purchasePrice: 4321 });
    const { publicData } = buildSummary(input({ members, ratings: ABC.flatMap((id) => ratingsOf(id, [5, 5, 5, 5, 5])) }));
    expect(recapPublicSummarySchema.safeParse(publicData).error).toBeUndefined();
    const json = JSON.stringify(publicData);
    for (const secret of ["NOM DU MEMBRE", "4321", "m0", "r0", "additions", "profiles"]) expect(json).not.toContain(secret);
  });

  it("l'ordre des membres ne change pas le résultat", () => {
    const members = owners(6, ["c", "a", "b"]);
    const ids = (list: RecapMember[]) => buildSummary(input({ members: list })).publicData.mostAdded?.map((l) => l.jersey.jerseyId);
    expect(ids([...members].reverse())).toEqual(ids(members));
  });
});
