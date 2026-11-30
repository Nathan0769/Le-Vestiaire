import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { toRecapResponse } from "@/lib/recap/response";
import { recapResponseSchema } from "@/lib/recap/schema";
import type { RecapData, RecapScreen } from "@/types/recap";

const fixture = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../contracts/fixtures/recap.json"), "utf8")
);

const data = (money: RecapData["money"]): RecapData => ({
  version: 1,
  kind: "SEASON",
  money,
  screens: structuredClone(fixture.recap.screens),
});

const input = (overrides: Partial<Parameters<typeof toRecapResponse>[0]> = {}) => ({
  now: new Date("2027-01-10T12:00:00Z"),
  locale: "fr" as const,
  username: "exemple",
  isSupporter: false,
  data: data({ currency: "EUR", rateToEur: 1 }),
  share: null,
  ...overrides,
});

const share = {
  id: "AbCdEf123456",
  showUsername: true,
  showValue: false,
  showPlayer: true,
  revokedAt: null as Date | null,
};

const get = <T extends RecapScreen["type"]>(screens: RecapScreen[], type: T) =>
  screens.find((s) => s.type === type) as Extract<RecapScreen, { type: T }>;

describe("toRecapResponse", () => {
  it("redonne exactement la fixture du contrat", () => {
    expect(toRecapResponse(input({ share }))).toEqual(fixture);
  });

  it("convertit le total avec le taux figé, sur l'écran et la carte finale", () => {
    const { recap } = toRecapResponse(input({ data: data({ currency: "BRL", rateToEur: 0.16 }) }));
    expect([recap!.currency, get(recap!.screens, "value").total, get(recap!.screens, "final").value]).toEqual([
      "BRL", 11628.13, 11628.13,
    ]);
  });

  it("ne modifie pas les données figées", () => {
    const frozen = data({ currency: "BRL", rateToEur: 0.16 });
    const copy = structuredClone(frozen);
    toRecapResponse(input({ data: frozen }));
    expect(frozen).toEqual(copy);
  });

  it("garde une valeur absente", () => {
    const frozen = data({ currency: "BRL", rateToEur: 0.16 });
    get(frozen.screens, "final").value = null;
    const { recap } = toRecapResponse(input({ data: frozen }));
    expect(get(recap!.screens, "final").value).toBeNull();
  });

  it("ne montre pas un lien retiré", () => {
    expect(toRecapResponse(input({ share: { ...share, revokedAt: new Date() } })).share).toBeNull();
  });

  it("construit le lien dans la langue demandée", () => {
    expect(toRecapResponse(input({ share, locale: "de" })).share?.url).toBe(
      "https://le-vestiaire-foot.fr/de/bilan/2026/AbCdEf123456"
    );
  });

  it("respecte le contrat sans récap", () => {
    const response = toRecapResponse(input({ now: new Date("2027-02-02T00:00:00Z"), data: null }));
    expect(response).toMatchObject({ phase: "CLOSED", recap: null });
    expect(recapResponseSchema.safeParse(response).error).toBeUndefined();
  });
});
