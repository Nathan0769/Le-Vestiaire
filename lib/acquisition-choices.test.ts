import { describe, it, expect } from "vitest";
import { acquisitionChoices, acquisitionWrite, shouldAskAcquisition } from "@/lib/acquisition-choices";

const blank = { purchaseSource: null, isGift: false, isFromMysteryBox: false };

describe("shouldAskAcquisition", () => {
  it("demande quand rien n'est connu", () => {
    expect(shouldAskAcquisition(blank)).toBe(true);
  });
  it("ne redemande jamais une réponse connue : lieu, cadeau ou box", () => {
    expect(shouldAskAcquisition({ ...blank, purchaseSource: "VINTED" })).toBe(false);
    expect(shouldAskAcquisition({ ...blank, isGift: true })).toBe(false);
    expect(shouldAskAcquisition({ ...blank, isFromMysteryBox: true })).toBe(false);
  });
});

describe("acquisitionChoices", () => {
  it("12 choix, sans MatchWornShirt pour un maillot non porté", () => {
    const list = acquisitionChoices("REPLICA");
    expect(list).toHaveLength(12);
    expect(list).toContain("SPORTS_RETAILER");
    expect(list).not.toContain("MATCH_WORN_SHIRT");
    expect(list.slice(-4)).toEqual(["TRADE", "GIFT", "MYSTERY_BOX", "OTHER"]);
  });
  it("porté : MatchWornShirt en premier, à la place du magasin de sport", () => {
    const list = acquisitionChoices("MATCH_WORN");
    expect(list).toHaveLength(12);
    expect(list[0]).toBe("MATCH_WORN_SHIRT");
    expect(list).not.toContain("SPORTS_RETAILER");
  });
});

describe("acquisitionWrite", () => {
  it("cadeau et box cochent leur case, sans lieu ni prix", () => {
    expect(acquisitionWrite({ choice: "GIFT", price: 30 })).toEqual({ isGift: true, isFromMysteryBox: false, purchaseSource: null, purchaseSourceDetail: null });
    expect(acquisitionWrite({ choice: "MYSTERY_BOX" })).toEqual({ isGift: false, isFromMysteryBox: true, purchaseSource: null, purchaseSourceDetail: null });
  });
  it("échange : lieu sans prix", () => {
    expect(acquisitionWrite({ choice: "TRADE", price: 40 })).toEqual({ purchaseSource: "TRADE", purchaseSourceDetail: null });
  });
  it("lieu avec prix ; précision gardée seulement pour Autre", () => {
    expect(acquisitionWrite({ choice: "VINTED", price: 35, detail: "x" })).toEqual({ purchaseSource: "VINTED", purchaseSourceDetail: null, purchasePrice: 35 });
    expect(acquisitionWrite({ choice: "OTHER", detail: "  Marché des Barras " })).toEqual({ purchaseSource: "OTHER", purchaseSourceDetail: "Marché des Barras" });
    expect(acquisitionWrite({ choice: "OTHER", detail: "   " })).toEqual({ purchaseSource: "OTHER", purchaseSourceDetail: null });
  });
  it("choix inconnu : null", () => {
    expect(acquisitionWrite({ choice: "AMAZON" })).toBeNull();
  });
});
