import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { toPublicRecap } from "@/lib/recap/public";
import type { RecapData } from "@/types/recap";

const fixture = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../contracts/fixtures/recap.json"), "utf8")
);

const data = (money: RecapData["money"] = { currency: "EUR", rateToEur: 1 }): RecapData => ({
  version: 1,
  kind: "SEASON",
  money,
  screens: structuredClone(fixture.recap.screens),
});

const view = (hidden: Partial<Record<"showUsername" | "showValue" | "showPlayer", boolean>> = {}, frozen = data()) =>
  toPublicRecap(frozen, { showUsername: true, showValue: true, showPlayer: true, ...hidden }, "pseudo-membre");
const text = (...args: Parameters<typeof view>) => JSON.stringify(view(...args));
const types = (...args: Parameters<typeof view>) => view(...args).screens.map((s) => s.type);

describe("tout affiché", () => {
  it("montre le pseudo, la valeur et le joueur", () => {
    const shown = text();
    for (const value of ["pseudo-membre", "1860.5", "LACAZETTE"]) expect(shown).toContain(value);
  });

  it("garde tous les écrans, sauf l'envie", () => {
    expect(types()).toEqual(["intro", "count", "club", "era", "gem", "value", "profile", "player", "final"]);
  });

  it("convertit les montants au taux figé", () => {
    const shown = text({}, data({ currency: "BRL", rateToEur: 0.16 }));
    expect(shown).toContain("11628.13");
    expect(shown).not.toContain("1860.5");
  });
});

describe("toujours privé", () => {
  it("ne montre jamais l'envie", () => {
    expect(text()).not.toContain("jersey-ol-2001-third");
  });

  it("n'ajoute pas un champ inconnu d'un écran", () => {
    const frozen = data();
    for (const screen of frozen.screens) Object.assign(screen, { secret: "donnée-secrète" });
    expect(text({}, frozen)).not.toContain("donnée-secrète");
  });

  it("n'ajoute pas un champ inconnu d'un maillot", () => {
    const frozen = data();
    for (const screen of frozen.screens) {
      if ("jersey" in screen) Object.assign(screen.jersey, { secret: "donnée-secrète" });
      if ("jerseys" in screen) for (const jersey of screen.jerseys) Object.assign(jersey, { secret: "donnée-secrète" });
      if (screen.type === "final") for (const gem of screen.gems) Object.assign(gem, { secret: "donnée-secrète" });
    }
    expect(text({}, frozen)).not.toContain("donnée-secrète");
  });

  it("ne modifie pas les données figées", () => {
    const frozen = data();
    const copy = structuredClone(frozen);
    view({ showUsername: false, showValue: false, showPlayer: false }, frozen);
    expect(frozen).toEqual(copy);
  });
});

describe("masqué par le membre", () => {
  it("retire le pseudo", () => {
    expect(text({ showUsername: false })).not.toContain("pseudo-membre");
  });

  it("retire la valeur partout, écran compris", () => {
    expect(text({ showValue: false })).not.toContain("1860.5");
    expect(types({ showValue: false })).not.toContain("value");
  });

  it("ne donne pas non plus la devise quand la valeur est masquée", () => {
    expect(view({ showValue: false }, data({ currency: "BRL", rateToEur: 0.16 })).currency).toBeNull();
  });

  it("retire le joueur partout, écran compris", () => {
    expect(text({ showPlayer: false })).not.toContain("LACAZETTE");
    expect(types({ showPlayer: false })).not.toContain("player");
  });
});
