import { describe, it, expect } from "vitest";
import {
  PURCHASE_SOURCES,
  PURCHASE_SOURCES_LEGACY,
  normalizePurchaseSourceDetail,
  collectionItemFieldError,
  acquisitionFieldError,
  normalizePatchInputs,
  COLLECTION_ITEM_LIMITS,
} from "@/lib/collection-item-rules";

const valid = { size: "M", condition: "MINT" };

describe("collectionItemFieldError", () => {
  it("accepte un maillot minimal valide", () => {
    expect(collectionItemFieldError(valid)).toBeNull();
  });

  it("refuse une version inconnue", () => {
    expect(collectionItemFieldError({ ...valid, version: "FAKE" })?.code).toBe("VERSION_INVALID");
  });

  it("exige la taille avant l'état", () => {
    expect(collectionItemFieldError({})?.code).toBe("SIZE_REQUIRED");
  });

  it("exige l'état", () => {
    expect(collectionItemFieldError({ size: "M" })?.code).toBe("CONDITION_REQUIRED");
  });

  it("refuse une date d'achat future", () => {
    const future = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    expect(collectionItemFieldError({ ...valid, purchaseDate: future })?.code).toBe("PURCHASE_DATE_IN_FUTURE");
  });

  it("borne le numéro de joueur", () => {
    expect(collectionItemFieldError({ ...valid, playerNumber: COLLECTION_ITEM_LIMITS.playerNumberMax })).toBeNull();
    expect(collectionItemFieldError({ ...valid, playerNumber: 0 })?.code).toBe("PLAYER_NUMBER_INVALID");
  });

  it("borne la longueur des notes", () => {
    const notes = "a".repeat(COLLECTION_ITEM_LIMITS.notesMax + 1);
    expect(collectionItemFieldError({ ...valid, notes })?.code).toBe("NOTES_TOO_LONG");
  });

  it("exige une URL de certificat en https", () => {
    expect(collectionItemFieldError({ ...valid, certificateUrl: "http://example.com" })?.code).toBe("CERTIFICATE_URL_NOT_HTTPS");
    expect(collectionItemFieldError({ ...valid, certificateUrl: "pas une url" })?.code).toBe("CERTIFICATE_URL_INVALID");
  });

  it("refuse un prix négatif", () => {
    expect(collectionItemFieldError({ ...valid, purchasePrice: -1 })?.code).toBe("PURCHASE_PRICE_INVALID");
  });

  it("refuse une devise d'achat hors liste", () => {
    expect(collectionItemFieldError({ ...valid, purchaseCurrency: "XYZ" })?.code).toBe("PURCHASE_CURRENCY_INVALID");
  });

  it("accepte une devise supportée ou absente", () => {
    expect(collectionItemFieldError({ ...valid, purchaseCurrency: "BRL" })).toBeNull();
    expect(collectionItemFieldError({ ...valid, purchaseCurrency: undefined })).toBeNull();
  });
});

describe("normalizePatchInputs", () => {
  it("dédoublonne les patchs et nettoie les labels", () => {
    expect(normalizePatchInputs([{ patchId: "a" }, { patchId: "a" }, { customLabel: "  Fait main " }])).toEqual({
      ok: true,
      patches: [{ patchId: "a", customLabel: undefined }, { patchId: undefined, customLabel: "Fait main" }],
    });
  });

  it("refuse un label trop long", () => {
    const label = "a".repeat(COLLECTION_ITEM_LIMITS.patchLabelMax + 1);
    const result = normalizePatchInputs([{ customLabel: label }]);
    expect(result.ok === false && result.code).toBe("PATCH_LABEL_TOO_LONG");
  });

  it("refuse un patch vide et une valeur qui n'est pas un tableau", () => {
    expect(normalizePatchInputs([{}]).ok).toBe(false);
    expect(normalizePatchInputs("x").ok).toBe(false);
  });
});

// Phase 2 de la cote (2026-11-22) : lieu d'achat, source « achats des membres ».
describe("lieu d'achat", () => {
  it("liste les 11 lieux proposés", () => {
    expect(PURCHASE_SOURCES).toEqual([
      "OFFICIAL_STORE",
      "SPORTS_RETAILER",
      "CFS",
      "LE_PARC",
      "VINTED",
      "EBAY",
      "LEBONCOIN",
      "VINTAGE_SHOP",
      "TRADE",
      "MATCH_WORN_SHIRT",
      "OTHER",
    ]);
  });
  // Apps iOS publiées avant le 2026-12-22 : elles afficheraient « TRADE » en brut.
  it("garde la liste d'avant pour les apps publiées", () => {
    expect(PURCHASE_SOURCES_LEGACY).toEqual([
      "OFFICIAL_STORE",
      "SPORTS_RETAILER",
      "CFS",
      "LE_PARC",
      "VINTED",
      "EBAY",
      "LEBONCOIN",
      "VINTAGE_SHOP",
      "OTHER",
    ]);
  });
  it("refuse un lieu hors liste, accepte vide ou absent", () => {
    expect(collectionItemFieldError({ ...valid, purchaseSource: "AMAZON" })?.code).toBe("PURCHASE_SOURCE_INVALID");
    expect(collectionItemFieldError({ ...valid, purchaseSource: "VINTED" })).toBeNull();
    expect(collectionItemFieldError({ ...valid, purchaseSource: null })).toBeNull();
    expect(collectionItemFieldError(valid)).toBeNull();
  });
  it("accepte échange et MatchWornShirt", () => {
    expect(collectionItemFieldError({ ...valid, purchaseSource: "TRADE" })).toBeNull();
    expect(collectionItemFieldError({ ...valid, purchaseSource: "MATCH_WORN_SHIRT" })).toBeNull();
  });
  it("refuse une précision du lieu trop longue", () => {
    const max = COLLECTION_ITEM_LIMITS.purchaseSourceDetailMax;
    expect(collectionItemFieldError({ ...valid, purchaseSource: "OTHER", purchaseSourceDetail: "x".repeat(max) })).toBeNull();
    expect(
      collectionItemFieldError({ ...valid, purchaseSource: "OTHER", purchaseSourceDetail: "x".repeat(max + 1) })?.code
    ).toBe("PURCHASE_SOURCE_DETAIL_TOO_LONG");
  });
});

describe("normalizePurchaseSourceDetail", () => {
  it("gardée et nettoyée pour Autre, vide = null", () => {
    expect(normalizePurchaseSourceDetail("OTHER", "  unbonmaillot ")).toBe("unbonmaillot");
    expect(normalizePurchaseSourceDetail("OTHER", " ")).toBeNull();
  });
  it("vidée pour un autre lieu ou sans lieu", () => {
    expect(normalizePurchaseSourceDetail("VINTED", "x")).toBeNull();
    expect(normalizePurchaseSourceDetail("", "x")).toBeNull();
    expect(normalizePurchaseSourceDetail(null, "x")).toBeNull();
  });
  it("champ absent (app plus ancienne) : valeur enregistrée gardée", () => {
    expect(normalizePurchaseSourceDetail(undefined, undefined)).toBeUndefined();
    expect(normalizePurchaseSourceDetail("OTHER", undefined)).toBeUndefined();
  });
});

// « Comment l'as-tu eu ? » n'écrit que la provenance : ni taille ni état à valider.
describe("acquisitionFieldError", () => {
  it("accepte une réponse sans taille ni état", () => {
    expect(acquisitionFieldError({ purchasePrice: 35, purchaseCurrency: "EUR", purchaseSourceDetail: "Marché" })).toBeNull();
  });

  it("refuse un prix négatif, une devise inconnue et une précision trop longue", () => {
    expect(acquisitionFieldError({ purchasePrice: -1 })?.code).toBe("PURCHASE_PRICE_INVALID");
    expect(acquisitionFieldError({ purchaseCurrency: "XYZ" })?.code).toBe("PURCHASE_CURRENCY_INVALID");
    expect(
      acquisitionFieldError({ purchaseSourceDetail: "x".repeat(COLLECTION_ITEM_LIMITS.purchaseSourceDetailMax + 1) })?.code
    ).toBe("PURCHASE_SOURCE_DETAIL_TOO_LONG");
  });
});
