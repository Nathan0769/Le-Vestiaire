import { describe, it, expect } from "vitest";
import {
  RECAP_CLOSES_AT,
  RECAP_OPENS_AT,
  SEASON_END,
  SEASON_START,
  canPreviewRecap,
  isInSeason,
  isRecapVisible,
  recapPhase,
  recapTeaser,
} from "@/lib/recap/window";

const before = (d: Date) => new Date(d.getTime() - 1);

describe("bornes", () => {
  it("correspondent à minuit, heure de Paris", () => {
    const paris = (d: Date) =>
      new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "medium" }).format(d);
    expect([SEASON_START, SEASON_END, RECAP_OPENS_AT, RECAP_CLOSES_AT].map(paris)).toEqual([
      "01/01/2026 00:00:00",
      "01/01/2027 00:00:00",
      "04/01/2027 00:00:00",
      "01/02/2027 00:00:00",
    ]);
  });
});

describe("isInSeason", () => {
  it("compte un ajout au tout début de 2026", () => {
    expect(isInSeason(SEASON_START)).toBe(true);
  });

  it("ignore un ajout 1 ms avant 2026", () => {
    expect(isInSeason(before(SEASON_START))).toBe(false);
  });

  it("compte un ajout 1 ms avant 2027", () => {
    expect(isInSeason(before(SEASON_END))).toBe(true);
  });

  it("ignore un ajout au tout début de 2027", () => {
    expect(isInSeason(SEASON_END)).toBe(false);
  });
});

describe("recapPhase", () => {
  it.each([
    ["1 ms avant l'ouverture", before(RECAP_OPENS_AT), "BEFORE"],
    ["à l'ouverture", RECAP_OPENS_AT, "OPEN"],
    ["1 ms avant la fermeture", before(RECAP_CLOSES_AT), "OPEN"],
    ["à la fermeture", RECAP_CLOSES_AT, "CLOSED"],
  ])("%s", (_label, now, phase) => {
    expect(recapPhase(now)).toBe(phase);
  });
});

describe("isRecapVisible", () => {
  it("cache le récap avant l'ouverture", () => {
    expect(isRecapVisible(before(RECAP_OPENS_AT), false)).toBe(false);
  });

  it("montre l'aperçu avant l'ouverture", () => {
    expect(isRecapVisible(before(RECAP_OPENS_AT), true)).toBe(true);
  });

  it("montre le récap à tous pendant l'ouverture", () => {
    expect(isRecapVisible(RECAP_OPENS_AT, false)).toBe(true);
  });

  it("n'a plus d'aperçu après la fermeture", () => {
    expect(isRecapVisible(RECAP_CLOSES_AT, true)).toBe(false);
  });
});

describe("canPreviewRecap", () => {
  it.each(["admin", "superadmin"])("autorise le rôle %s", (role) => {
    expect(canPreviewRecap({ id: "u1", role }, undefined)).toBe(true);
  });

  it("autorise un id de la liste, espaces compris", () => {
    expect(canPreviewRecap({ id: "u2", role: "user" }, "u1, u2 ")).toBe(true);
  });

  it("refuse un id absent de la liste", () => {
    expect(canPreviewRecap({ id: "u", role: "user" }, "u1,u2")).toBe(false);
  });

  it.each([undefined, "", " , "])("refuse un membre quand la liste est vide (%j)", (ids) => {
    expect(canPreviewRecap({ id: "", role: null }, ids)).toBe(false);
  });
});

describe("recapTeaser", () => {
  it("invite à ajouter ses maillots jusqu'à la dernière milliseconde de 2026", () => {
    expect(recapTeaser(new Date("2026-12-19T12:00:00Z"))).toBe("add");
    expect(recapTeaser(before(SEASON_END))).toBe("add");
  });

  it("n'invite plus à ajouter du 1er au 3 janvier : ces ajouts ne comptent pas", () => {
    expect(recapTeaser(SEASON_END)).toBe("wait");
    expect(recapTeaser(before(RECAP_OPENS_AT))).toBe("wait");
  });

  it("disparaît à l'ouverture et après la fermeture", () => {
    expect(recapTeaser(RECAP_OPENS_AT)).toBeNull();
    expect(recapTeaser(RECAP_CLOSES_AT)).toBeNull();
  });
});
