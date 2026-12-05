import { describe, it, expect } from "vitest";
import type { ValuationContext } from "@/lib/market-value/collection-valuation";
import { computeRecap } from "@/lib/recap/compute";
import { recapDataSchema, SCREEN_TYPES } from "@/lib/recap/schema";
import type { RecapInternal, RecapItem, RecapMember } from "@/lib/recap/types";
import type { RecapScreen } from "@/types/recap";
import { makeItem, makeJersey } from "@/__tests__/helpers/recap-factories";

const IN_2025 = new Date("2025-06-01T12:00:00Z");
const IN_2026 = new Date("2026-06-01T12:00:00Z");
const IN_2027 = new Date("2027-01-02T12:00:00Z");

const internal: RecapInternal = {
  additions: { "1": 8, "5": 1, "20": 1 },
  profiledMembers: 100,
  profiles: { loyal: 10, printer: 10 },
};

const ctx = (bases: Record<string, number> = {}): ValuationContext => ({
  marketBase: new Map(Object.entries(bases)),
  marketConfidence: new Map(Object.keys(bases).map((id) => [id, "high"])),
  siteAverageBuy: new Map(),
  rates: { EUR: 1, BRL: 0.2 },
});

const member = (items: RecapItem[], overrides: Partial<RecapMember> = {}): RecapMember => ({
  userId: "membre",
  currency: null,
  favoriteClubId: null,
  items,
  wishes: [],
  ...overrides,
});

const added = (createdAt: Date, n: number) => Array.from({ length: n }, () => makeItem({ createdAt }));
const compute = (m: RecapMember, context = ctx()) => computeRecap(m, internal, context)!;
const get = <T extends RecapScreen["type"]>(result: ReturnType<typeof compute>, type: T) =>
  result.data.screens.find((s) => s.type === type) as Extract<RecapScreen, { type: T }>;

describe("type de récap", () => {
  it("ne calcule rien sans maillot", () => {
    expect(computeRecap(member([]), internal, ctx())).toBeNull();
  });

  it("SEASON avec un seul ajout en 2026", () => {
    expect(compute(member([...added(IN_2025, 4), ...added(IN_2026, 1)])).data.kind).toBe("SEASON");
  });

  it("LOCKER pour un ancien membre sans ajout en 2026", () => {
    expect(compute(member(added(IN_2025, 4))).data.kind).toBe("LOCKER");
  });

  it("LOCKER pour un premier maillot ajouté en janvier 2027", () => {
    expect(compute(member(added(IN_2027, 1))).data.kind).toBe("LOCKER");
  });
});

describe("maillots comptés", () => {
  it("SEASON : compte les ajouts de 2026 et la collection au 31 décembre", () => {
    const result = compute(member([...added(IN_2025, 2), ...added(IN_2026, 5), ...added(IN_2027, 9)]));
    expect([get(result, "count").count, result.jerseyCount]).toEqual([5, 7]);
  });

  it("SEASON : un ajout de 2027 n'est jamais une pépite", () => {
    const late = makeItem({ createdAt: IN_2027, jersey: { jerseyId: "tardif" } });
    const result = compute(member([...added(IN_2026, 2), late]), ctx({ tardif: 900 }));
    expect(JSON.stringify(result.data)).not.toContain("tardif");
  });

  it("LOCKER : compte toute la collection, 2027 comprise", () => {
    const result = compute(member([...added(IN_2025, 2), ...added(IN_2027, 3)]));
    expect([get(result, "count").count, result.jerseyCount]).toEqual([5, 5]);
  });

  it("exclut une envie ajoutée à la collection en 2027", () => {
    const jersey = makeJersey({ jerseyId: "envie" });
    const items = [...added(IN_2026, 1), makeItem({ createdAt: IN_2027, jersey })];
    const result = compute(member(items, { wishes: [{ priority: 2, createdAt: IN_2026, jersey }] }));
    expect(get(result, "wish")).toBeUndefined();
  });
});

describe("chiffres communs figés", () => {
  it("compare avec la référence figée", () => {
    // 5 ajouts : 2 membres sur 10 en ont autant ou plus, lui compris
    expect(get(compute(member(added(IN_2026, 5))), "count").topPercent).toBe(20);
  });

  it("ne compare pas « Ton vestiaire »", () => {
    expect(get(compute(member(added(IN_2025, 30))), "count").topPercent).toBeNull();
  });

  it("lit la fréquence du profil dans la référence figée, même pour « Ton vestiaire »", () => {
    expect(get(compute(member(added(IN_2025, 3))), "profile")).toMatchObject({ key: "loyal", oneIn: 10 });
  });

  it("ne modifie pas la référence", () => {
    const copy = structuredClone(internal);
    compute(member(added(IN_2025, 3)));
    expect(internal).toEqual(copy);
  });
});

describe("monnaie", () => {
  it("fige la devise et le taux du membre", () => {
    const m = member([makeItem({ jersey: { jerseyId: "a" } })], { currency: "BRL" });
    expect(compute(m, ctx({ a: 50 })).data.money).toEqual({ currency: "BRL", rateToEur: 0.2 });
  });

  it("ne donne jamais la valeur totale du vestiaire, même avec des maillots cotés", () => {
    const m = member([makeItem({ jersey: { jerseyId: "a" } })]);
    const result = compute(m, ctx({ a: 50 }));
    expect(result.data.screens.map((s) => s.type)).not.toContain("value");
    expect(JSON.stringify(result.data.screens)).not.toMatch(/"(value|total)"/);
  });

  it.each([null, "XXX", "USD"])("revient à l'euro quand la devise %j n'a pas de taux", (currency) => {
    expect(compute(member(added(IN_2026, 1), { currency })).data.money).toEqual({ currency: "EUR", rateToEur: 1 });
  });
});

describe("données figées", () => {
  const rich = () => {
    const items = [
      makeItem({ playerName: "Lacazette", playerNumber: 10, purchasePrice: 123.45, jersey: { jerseyId: "a", season: "1999-00" } }),
      makeItem({ playerName: "Lacazette", playerNumber: 10, jersey: { jerseyId: "b", season: "2026-27" } }),
      makeItem({ jersey: { jerseyId: "c" } }),
      makeItem({ jersey: { jerseyId: "d" } }),
    ];
    const wishes = [{ priority: 2, createdAt: IN_2026, jersey: makeJersey() }];
    return compute(member(items, { userId: "id-du-membre", wishes }), ctx({ a: 77.7, b: 60, c: 50 }));
  };

  it("contient tous les écrans et respecte le schéma", () => {
    const { data } = rich();
    expect(data.screens.map((s) => s.type)).toEqual([...SCREEN_TYPES]);
    expect(recapDataSchema.safeParse(data).error).toBeUndefined();
  });

  it.each([
    ["l'id du membre", "id-du-membre"],
    ["un prix d'achat", "123.45"],
    ["la cote d'une pépite", "77.7"],
    // 77,7 × 1,38 (flocage)
    ["la valeur d'une pépite", "107.23"],
  ])("ne contient pas %s", (_label, secret) => {
    const { data } = rich();
    const withoutTotals = JSON.stringify(data, (key, v) => (key === "total" || key === "value" ? undefined : v));
    expect(withoutTotals).not.toContain(secret);
  });
});
