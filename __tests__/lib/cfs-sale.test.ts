import { describe, it, expect } from "vitest";
import { CFS_SALE, isCfsSaleActive } from "@/lib/cfs-sale";

const sale = { percent: 20, promoCode: "TEST", endsAt: new Date("2026-12-01T08:00:00Z") };

describe("isCfsSaleActive", () => {
  it("est active juste avant la fin", () => {
    expect(isCfsSaleActive(new Date("2026-12-01T07:59:59Z"), sale)).toBe(true);
  });

  it("s'arrête à l'heure de fin", () => {
    expect(isCfsSaleActive(new Date("2026-12-01T08:00:00Z"), sale)).toBe(false);
  });

  it("reste masquée sans code", () => {
    expect(isCfsSaleActive(new Date("2026-11-30T12:00:00Z"), { ...sale, promoCode: "" })).toBe(false);
  });
});

describe("CFS_SALE", () => {
  it("finit le 1er décembre 2026 à 9h, heure de Paris", () => {
    const end = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      dateStyle: "short",
      timeStyle: "short",
    }).format(CFS_SALE.endsAt);
    expect(end).toBe("01/12/2026 09:00");
  });
});
