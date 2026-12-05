import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { PROFILE_KEYS, SCREEN_TYPES, recapDataSchema, recapResponseSchema } from "@/lib/recap/schema";

const fixture = (name: string) =>
  JSON.parse(readFileSync(path.resolve(__dirname, `../../../contracts/fixtures/${name}.json`), "utf8"));

const full = () => fixture("recap");
const reduced = () => fixture("recap.reduced");
const screen = (body: ReturnType<typeof full>, type: string) =>
  body.recap.screens.find((s: { type: string }) => s.type === type);
const stored = () => {
  const { kind, screens } = full().recap;
  return { version: 1, kind, money: { currency: "EUR", rateToEur: 1 }, screens };
};

describe("contrat recap", () => {
  it("accepte le récap complet", () => {
    expect(recapResponseSchema.safeParse(full()).error).toBeUndefined();
  });

  it("contient tous les types d'écran, dans l'ordre", () => {
    expect(full().recap.screens.map((s: { type: string }) => s.type)).toEqual([...SCREEN_TYPES]);
  });

  it("accepte le récap réduit à 1 maillot", () => {
    expect(recapResponseSchema.safeParse(reduced()).error).toBeUndefined();
  });

  it("ne garde que 3 écrans dans le récap réduit", () => {
    expect(reduced().recap.screens.map((s: { type: string }) => s.type)).toEqual(["intro", "count", "final"]);
  });

  it("accepte « Ton vestiaire », valeurs facultatives vides", () => {
    expect(recapResponseSchema.safeParse(fixture("recap.locker")).error).toBeUndefined();
  });

  it("accepte une réponse sans récap ni partage", () => {
    expect(recapResponseSchema.safeParse({ ...full(), phase: "CLOSED", recap: null, share: null }).success).toBe(true);
  });

  it("refuse un type d'écran inconnu", () => {
    const body = full();
    body.recap.screens[0].type = "supporter";
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse un kind inconnu", () => {
    const body = full();
    body.recap.kind = "YEAR";
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse un écran de valeur totale, retiré le 02/12", () => {
    const body = full();
    body.recap.screens.push({ type: "value", total: 1861, valuedCount: 22, totalCount: 24 });
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse une pépite avec un montant", () => {
    const body = full();
    screen(body, "gem").amount = 145;
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse une envie avec une offre", () => {
    const body = full();
    screen(body, "wish").offer = { price: 89 };
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse une devinette sans la bonne réponse", () => {
    const body = full();
    const gem = screen(body, "gem");
    gem.choices = gem.choices.map((c: object, i: number) => ({ ...c, jerseyId: `autre-${i}` }));
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });

  it("refuse un top au-delà de 50 %", () => {
    const body = full();
    screen(body, "count").topPercent = 51;
    expect(recapResponseSchema.safeParse(body).success).toBe(false);
  });
});

describe("données figées", () => {
  it("accepte les écrans d'un récap", () => {
    expect(recapDataSchema.safeParse(stored()).error).toBeUndefined();
  });

  it("refuse une donnée personnelle en plus", () => {
    expect(recapDataSchema.safeParse({ ...stored(), email: "a@exemple.fr" }).success).toBe(false);
  });

  it("refuse un taux de change nul", () => {
    expect(recapDataSchema.safeParse({ ...stored(), money: { currency: "EUR", rateToEur: 0 } }).success).toBe(false);
  });
});

describe("profils", () => {
  it("compte 16 clés différentes", () => {
    expect(new Set(PROFILE_KEYS).size).toBe(16);
  });
});
