import { describe, expect, it } from "vitest";
import { approvalBlockers, cronDecision, type RunRow } from "@/lib/recap/run-rules";
import { SEASON_END } from "@/lib/recap/window";

const COMMIT = "abc123";
const after = (ms: number) => new Date(SEASON_END.getTime() + ms);
const HOUR = 3_600_000;

const rehearsal = { season: 200, locker: 100, empty: 400, errors: 0, estimatedMs: 60_000 };
const run = (overrides: Partial<RunRow> = {}): RunRow => ({
  rehearsedAt: new Date("2026-12-31T19:00:00+01:00"),
  rehearsalCommit: COMMIT,
  rehearsal,
  approvedAt: new Date("2026-12-31T19:10:00+01:00"),
  disabled: false,
  startedAt: null,
  ...overrides,
});

describe("cronDecision", () => {
  it("tout est bon : calcul à 0h05", () => {
    expect(cronDecision(run(), after(5 * 60_000), COMMIT)).toBe("RUN");
    expect(cronDecision(run(), SEASON_END, COMMIT)).toBe("RUN");
    expect(cronDecision(run(), after(HOUR - 1), COMMIT)).toBe("RUN");
  });

  it.each([
    ["1 ms avant minuit", after(-1)],
    ["1 h après minuit", after(HOUR)],
    ["un an plus tard", new Date("2027-12-31T23:05:00Z")],
  ])("hors fenêtre : %s", (_, now) => {
    expect(cronDecision(run(), now, COMMIT)).toBe("OUTSIDE_WINDOW");
  });

  it.each([
    ["aucune ligne en base", null, COMMIT, "NOT_APPROVED"],
    ["sans drapeau", run({ approvedAt: null }), COMMIT, "NOT_APPROVED"],
    ["interrupteur coupé, même avec le drapeau", run({ disabled: true }), COMMIT, "DISABLED"],
    ["déjà démarré", run({ startedAt: SEASON_END }), COMMIT, "ALREADY_STARTED"],
    ["autre commit", run(), "def456", "OTHER_COMMIT"],
    ["commit inconnu", run({ rehearsalCommit: null }), undefined, "OTHER_COMMIT"],
  ] as const)("refus : %s", (_, row, commit, reason) => {
    expect(cronDecision(row, after(1), commit)).toBe(reason);
  });
});

describe("approvalBlockers", () => {
  const PRICES = new Date("2026-12-31T04:02:00Z");
  const at = new Date("2026-12-31T19:05:00+01:00");
  const blockers = (row: RunRow | null, o: { now?: Date; commit?: string; prices?: Date | null } = {}) =>
    approvalBlockers(row, { now: o.now ?? at, commit: o.commit ?? COMMIT, pricesAt: o.prices === undefined ? PRICES : o.prices });

  it("tout est bon : autorisation possible", () => {
    expect(blockers(run({ approvedAt: null }))).toEqual([]);
  });

  it.each([
    ["aucune répétition", null, {}, "NO_REHEARSAL"],
    ["répétition avant 19h", run({ rehearsedAt: new Date("2026-12-31T18:59:59+01:00") }), {}, "REHEARSAL_TOO_EARLY"],
    ["une erreur", run({ rehearsal: { ...rehearsal, errors: 1 } }), {}, "REHEARSAL_ERRORS"],
    ["plus de 150 s", run({ rehearsal: { ...rehearsal, estimatedMs: 150_001 } }), {}, "REHEARSAL_TOO_SLOW"],
    ["résultat illisible", run({ rehearsal: { errors: "0" } }), {}, "NO_REHEARSAL"],
    ["autre commit", run(), { commit: "def456" }, "OTHER_COMMIT"],
    ["cotes de la veille", run(), { prices: new Date("2026-12-30T04:02:00Z") }, "PRICES_OUTDATED"],
    ["aucune cote", run(), { prices: null }, "PRICES_OUTDATED"],
    ["interrupteur coupé", run({ disabled: true }), {}, "DISABLED"],
    ["déjà démarré", run({ startedAt: SEASON_END }), {}, "ALREADY_STARTED"],
    ["fenêtre passée", run(), { now: after(HOUR) }, "WINDOW_PASSED"],
  ] as const)("refus : %s", (_, row, options, reason) => {
    expect(blockers(row as RunRow | null, options)).toContain(reason);
  });
});
