import { describe, expect, it } from "vitest";
import { catchUpDecision, cronDecision, recapReadiness, rehearsalDecision, type RunRow } from "@/lib/recap/run-rules";
import { SEASON_END } from "@/lib/recap/window";

const after = (ms: number) => new Date(SEASON_END.getTime() + ms);
const MINUTE = 60_000;
const HOUR = 3_600_000;

const rehearsal = { season: 200, locker: 100, empty: 400, errors: 0, estimatedMs: 60_000 };
const run = (overrides: Partial<RunRow> = {}): RunRow => ({
  // Répétition automatique de 23h à Paris
  rehearsedAt: new Date("2026-12-31T23:02:00+01:00"),
  rehearsal,
  approvedAt: new Date("2026-12-24T18:00:00+01:00"),
  disabled: false,
  startedAt: null,
  status: null,
  ...overrides,
});

describe("rehearsalDecision : répétition automatique du 31/12 vers 23h", () => {
  it("armé : répétition entre 22h30 et minuit", () => {
    expect(rehearsalDecision(run({ rehearsedAt: null, rehearsal: null }), new Date("2026-12-31T23:00:00+01:00"))).toBe("RUN");
    expect(rehearsalDecision(run(), new Date("2026-12-31T22:30:00+01:00"))).toBe("RUN");
  });

  it.each([
    ["22h29", new Date("2026-12-31T22:29:00+01:00")],
    ["minuit", SEASON_END],
    ["le 31/12 suivant", new Date("2027-12-31T23:00:00+01:00")],
  ])("hors fenêtre : %s", (_, now) => {
    expect(rehearsalDecision(run(), now)).toBe("OUTSIDE_WINDOW");
  });

  it.each([
    ["non armé", run({ approvedAt: null }), "NOT_ARMED"],
    ["aucune ligne", null, "NOT_ARMED"],
    ["interrupteur coupé", run({ disabled: true }), "DISABLED"],
    ["calcul déjà lancé", run({ startedAt: new Date("2026-12-31T20:00:00Z") }), "ALREADY_STARTED"],
  ] as const)("refus : %s", (_, row, reason) => {
    expect(rehearsalDecision(row, new Date("2026-12-31T23:00:00+01:00"))).toBe(reason);
  });
});

describe("cronDecision : calcul de 0h05", () => {
  it("répétition sans erreur de moins de 2 h, durée estimée sous 150 s : calcul", () => {
    expect(cronDecision(run(), after(5 * MINUTE))).toBe("RUN");
    expect(cronDecision(run(), SEASON_END)).toBe("RUN");
    expect(cronDecision(run({ rehearsal: { ...rehearsal, estimatedMs: 150_000 } }), after(5 * MINUTE))).toBe("RUN");
  });

  it("aucune condition sur la version déployée", () => {
    expect(cronDecision(run({ rehearsalCommit: "autre" } as Partial<RunRow>), after(5 * MINUTE))).toBe("RUN");
  });

  it.each([
    ["1 ms avant minuit", after(-1)],
    ["1 h après minuit", after(HOUR)],
    ["un an plus tard", new Date("2027-12-31T23:05:00Z")],
  ])("hors fenêtre : %s", (_, now) => {
    expect(cronDecision(run(), now)).toBe("OUTSIDE_WINDOW");
  });

  it.each([
    ["non armé", run({ approvedAt: null }), "NOT_ARMED"],
    ["aucune ligne en base", null, "NOT_ARMED"],
    ["interrupteur coupé", run({ disabled: true }), "DISABLED"],
    ["déjà démarré", run({ startedAt: SEASON_END }), "ALREADY_STARTED"],
    ["aucune répétition", run({ rehearsedAt: null, rehearsal: null }), "NO_REHEARSAL"],
    ["résultat illisible", run({ rehearsal: { errors: "0" } }), "NO_REHEARSAL"],
    ["répétition de plus de 2 h", run({ rehearsedAt: new Date(SEASON_END.getTime() + 5 * MINUTE - 2 * HOUR - 1) }), "REHEARSAL_TOO_OLD"],
    ["une erreur", run({ rehearsal: { ...rehearsal, errors: 1 } }), "REHEARSAL_ERRORS"],
    ["plus de 150 s", run({ rehearsal: { ...rehearsal, estimatedMs: 150_001 } }), "REHEARSAL_TOO_SLOW"],
  ] as const)("refus : %s", (_, row, reason) => {
    expect(cronDecision(row as RunRow | null, after(5 * MINUTE))).toBe(reason);
  });
});

describe("catchUpDecision : reprise automatique, 1/01 au 3/01 à 6h", () => {
  const sixAm = (day: 1 | 2 | 3) => new Date(`2027-01-0${day}T06:00:00+01:00`);
  const started = { startedAt: new Date("2027-01-01T00:05:00+01:00") };

  it.each([
    ["jamais lancé (0h05 refusé)", run()],
    ["terminé avec des erreurs", run({ ...started, status: "FAILED" })],
    ["coupé par Vercel, RUNNING depuis plus de 10 min", run({ ...started, status: "RUNNING" })],
    ["arrêté puis interrupteur rétabli", run({ ...started, status: "STOPPED" })],
  ])("reprise : %s", (_, row) => {
    for (const day of [1, 2, 3] as const) expect(catchUpDecision(row, sixAm(day))).toBe("RUN");
  });

  it("calcul terminé sans erreur : rien", () => {
    expect(catchUpDecision(run({ ...started, status: "DONE" }), sixAm(1))).toBe("DONE");
  });

  it("calcul lancé il y a moins de 10 min : rien", () => {
    expect(catchUpDecision(run({ startedAt: new Date("2027-01-01T05:55:00+01:00"), status: "RUNNING" }), sixAm(1))).toBe("RUNNING");
  });

  it.each([
    ["non armé", run({ approvedAt: null }), "NOT_ARMED"],
    ["interrupteur coupé", run({ disabled: true }), "DISABLED"],
  ] as const)("refus : %s", (_, row, reason) => {
    expect(catchUpDecision(row, sixAm(1))).toBe(reason);
  });

  it.each([
    ["1/01 à 5h29", new Date("2027-01-01T05:29:00+01:00")],
    ["dès l'ouverture du 4/01", new Date("2027-01-04T00:00:00+01:00")],
    ["un an plus tard", new Date("2028-01-01T06:00:00+01:00")],
  ])("hors fenêtre : %s", (_, now) => {
    expect(catchUpDecision(run(), now)).toBe("OUTSIDE_WINDOW");
  });
});

describe("recapReadiness : le push du 4/01 part si le calcul est terminé, avec moins de 1 % d'erreurs", () => {
  it("terminé sans erreur", () => {
    expect(recapReadiness({ status: "DONE", errors: 0, recapCount: 300 })).toBe("READY");
  });

  it("terminé avec des erreurs sous 1 % des récaps écrits", () => {
    expect(recapReadiness({ status: "FAILED", errors: 2, recapCount: 300 })).toBe("READY");
    expect(recapReadiness({ status: "FAILED", errors: 5, recapCount: 501 })).toBe("READY");
  });

  it("1 % ou plus : le push ne part pas", () => {
    expect(recapReadiness({ status: "FAILED", errors: 3, recapCount: 300 })).toBe("TOO_MANY_ERRORS");
    expect(recapReadiness({ status: "FAILED", errors: 5, recapCount: 500 })).toBe("TOO_MANY_ERRORS");
  });

  it.each([
    ["jamais lancé", null, null],
    ["en cours ou coupé par Vercel", "RUNNING", null],
    ["arrêté par l'interrupteur", "STOPPED", 0],
    ["planté avant la fin (sans totaux)", "FAILED", null],
  ])("pas terminé : %s", (_, status, errors) => {
    expect(recapReadiness({ status, errors, recapCount: 300 })).toBe("RECAP_NOT_DONE");
  });

  it("aucun récap écrit", () => {
    expect(recapReadiness({ status: "DONE", errors: 0, recapCount: 0 })).toBe("NO_RECAPS");
  });
});
