import { describe, it, expect } from "vitest";
import { valueItem, type ValuationContext } from "@/lib/market-value/collection-valuation";
import { toValuedItem, valueRecap } from "@/lib/recap/value";
import { makeItem } from "@/__tests__/helpers/recap-factories";

/** Cotes fiables par défaut : `context({ a: 50 })`. */
function context(
  bases: Record<string, number>,
  confidence: Record<string, string> = {}
): ValuationContext {
  return {
    marketBase: new Map(Object.entries(bases)),
    marketConfidence: new Map(Object.keys(bases).map((id) => [id, confidence[id] ?? "high"])),
    siteAverageBuy: new Map(),
    rates: { EUR: 1, BRL: 0.2 },
  };
}
const item = (jerseyId: string, overrides: Parameters<typeof makeItem>[0] = {}) =>
  makeItem({ ...overrides, jersey: { jerseyId, ...overrides.jersey } });
const gemIds = (...args: Parameters<typeof valueRecap>) => valueRecap(...args).gems.map((g) => g.jerseyId);

describe("total", () => {
  it("égale la somme de valueItem, comme la page Valeur", () => {
    const ctx = context({ a: 50, b: 33.33 });
    const items = [
      item("a", { condition: "MINT", playerName: "Test" }),
      item("b", { version: "AUTHENTIC", hasLongSleeves: true }),
      item("c", { purchasePrice: 100, purchaseCurrency: "BRL" }),
      item("a", { version: "REISSUE", purchasePrice: 40 }),
      item("b", { isSigned: true, hasAuthCertificate: true }),
      item("d"),
    ];
    const expected = items.reduce((sum, i) => sum + (valueItem(toValuedItem(i), ctx).value ?? 0), 0);
    expect(valueRecap(items, ctx).total).toBeCloseTo(expected, 2);
  });

  it("compte les maillots estimés, pas les autres", () => {
    expect(valueRecap([item("a"), item("inconnu")], context({ a: 50 })).valuedCount).toBe(1);
  });

  it("convertit un prix d'achat en euros", () => {
    expect(valueRecap([item("x", { purchasePrice: 100, purchaseCurrency: "BRL" })], context({})).total).toBe(20);
  });

  it("donne son prix d'achat à une réédition, pas la cote de l'original", () => {
    expect(valueRecap([item("a", { version: "REISSUE", purchasePrice: 40 })], context({ a: 300 })).total).toBe(40);
  });

  it("arrondit au centime", () => {
    const ctx = context({ a: 0.1, b: 0.2 });
    expect(valueRecap([item("a"), item("b")], ctx).total).toBe(0.3);
  });
});

describe("pépites", () => {
  it("range les 3 mieux cotées dans l'ordre", () => {
    const items = ["a", "b", "c", "d"].map((id) => item(id));
    expect(gemIds(items, context({ a: 10, b: 40, c: 20, d: 30 }))).toEqual(["b", "d", "c"]);
  });

  it.each(["REISSUE", "MATCH_WORN"])("exclut la version %s, même achetée très cher", (version) => {
    const items = [item("a", { version, purchasePrice: 999 }), item("b")];
    expect(gemIds(items, context({ a: 500, b: 20 }))).toEqual(["b"]);
  });

  it("exclut une signature sans certificat", () => {
    const items = [item("a", { isSigned: true }), item("b")];
    expect(gemIds(items, context({ a: 500, b: 20 }))).toEqual(["b"]);
  });

  it("exclut une cote peu fiable", () => {
    expect(gemIds([item("a"), item("b")], context({ a: 500, b: 20 }, { a: "low" }))).toEqual(["b"]);
  });

  it("garde une cote correcte", () => {
    expect(gemIds([item("a")], context({ a: 50 }, { a: "medium" }))).toEqual(["a"]);
  });

  it("exclut un maillot sans cote, estimé à son prix d'achat", () => {
    expect(gemIds([item("a", { purchasePrice: 999 })], context({}))).toEqual([]);
  });

  it("ne montre un maillot qu'une fois, à la valeur de son meilleur exemplaire", () => {
    const items = [item("a", { condition: "POOR" }), item("b"), item("a", { condition: "MINT" })];
    expect(gemIds(items, context({ a: 50, b: 55 }))).toEqual(["a", "b"]);
  });

  it("départage une égalité par l'ajout le plus ancien", () => {
    const items = [
      item("recent", { createdAt: new Date("2026-06-01") }),
      item("ancien", { createdAt: new Date("2026-01-01") }),
    ];
    expect(gemIds(items, context({ recent: 50, ancien: 50 }))).toEqual(["ancien", "recent"]);
  });

  it("ne donne aucun montant", () => {
    const { gems } = valueRecap([item("a")], context({ a: 777 }));
    expect(JSON.stringify(gems)).not.toContain("777");
  });
});
