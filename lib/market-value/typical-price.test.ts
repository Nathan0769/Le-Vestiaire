import { describe, it, expect } from "vitest";
import { typicalPurchasePrice } from "./typical-price";

describe("typicalPurchasePrice", () => {
  it("médiane des prix payés, pas la moyenne", () => {
    expect(typicalPurchasePrice([40, 50, 200])).toBe(50);
  });

  it("écarte les prix sous 40 % de la médiane (faux, prix mal saisis)", () => {
    // médiane brute 50 ; 2 et 15 écartés -> médiane de 45, 50, 60
    expect(typicalPurchasePrice([2, 15, 45, 50, 60])).toBe(50);
  });

  it("aucun prix : null", () => {
    expect(typicalPurchasePrice([])).toBeNull();
  });
});
