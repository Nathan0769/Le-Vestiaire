import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { GET } from "@/app/api/cron/year-recap/route";
import { POST as approve } from "@/app/api/admin/recap/approve/route";
import { POST as disable } from "@/app/api/admin/recap/disable/route";
import { POST as rehearse } from "@/app/api/admin/recap/rehearse/route";
import { requireRole } from "@/lib/check-permission";
import { checkRateLimit } from "@/lib/rate-limit";
import * as compute from "@/lib/recap/compute";
import { catchUpYearRecap, runYearRecap } from "@/lib/recap/run";
import { recapDataSchema, recapInternalSchema, recapPublicSummarySchema } from "@/lib/recap/schema";
import { reportError } from "@/lib/report-error";
import "@/__tests__/setup.integration";

vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/check-permission", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));
vi.mock("@/lib/recap/compute", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/recap/compute")>();
  return { ...actual, computeRecap: vi.fn(actual.computeRecap) };
});
vi.mock("@/lib/rate-limit", () => ({
  moderateRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test"),
  checkRateLimit: vi.fn(),
}));

const SECRET = "secret-de-test";
const EVENING = "2026-12-31T19:30:00+01:00";
const MIDNIGHT_FIVE = "2027-01-01T00:05:00+01:00";
const MORNING = "2027-01-01T10:00:00+01:00";
const LAST_MINUTE = new Date("2026-12-31T23:59:00+01:00");
const NEW_YEAR = new Date("2027-01-01T00:00:00+01:00");

const at = (date: string | Date) => vi.setSystemTime(new Date(date));
const cron = (secret: string | null = `Bearer ${SECRET}`) =>
  GET(new Request("http://localhost/api/cron/year-recap", { headers: secret === null ? {} : { Authorization: secret } }));
const setDisabled = (disabled: unknown) =>
  disable(new Request("http://localhost/api/admin/recap/disable", { method: "POST", body: JSON.stringify({ disabled }) }));
const run = () => prismaTest.yearRecapRun.findUnique({ where: { year: 2026 } });
const recaps = () => prismaTest.yearRecap.findMany({ orderBy: { id: "asc" } });

let jerseyIds: string[];
let n = 0;

async function addMember(dates: Date[], data: object = {}) {
  n += 1;
  const user = await createTestUser({ email: `recap-${n}@example.com`, username: `recapmembre${n}`, ...data });
  await prismaTest.userJersey.createMany({
    data: dates.map((createdAt, i) => ({ userId: user.id, jerseyId: jerseyIds[i % 3], condition: "GOOD" as const, createdAt })),
  });
  return user;
}

const JUNE = new Date("2026-06-01T12:00:00Z");
const IN_2025 = new Date("2025-06-01T12:00:00Z");

/** Répétition et drapeau du 31/12 au soir. */
async function approveRun() {
  at(EVENING);
  expect((await rehearse()).status).toBe(200);
  expect((await approve()).status).toBe(200);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(EVENING);
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "commit-en-ligne");
  vi.mocked(requireRole).mockResolvedValue({ error: null, session: { user: { id: "nathan" } } } as never);
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0 });
  vi.mocked(reportError).mockClear();
  vi.mocked(compute.computeRecap).mockClear();
  const league = await createTestLeague();
  const club = await createTestClub(league.id);
  jerseyIds = [];
  for (let i = 0; i < 3; i++) jerseyIds.push((await createTestJersey(club.id, { variant: 100 + i })).id);
  await prismaTest.jerseyMarketValue.create({
    data: { jerseyId: jerseyIds[0], baseValue: 90, confidence: "high", sampleSize: 9, sources: [], updatedAt: new Date("2026-12-31T04:01:00Z") },
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await prismaTest.yearRecapSummary.deleteMany();
  await prismaTest.yearRecapRun.deleteMany();
});

describe("cron : accès", () => {
  it.each([["absent", null], ["vide", "Bearer "], ["faux", "Bearer autre"]])("secret %s : 401", async (_, secret) => {
    expect((await cron(secret)).status).toBe(401);
  });

  it("CRON_SECRET non défini : 401, même avec « Bearer undefined »", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await cron("Bearer ")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", undefined);
    expect((await cron("Bearer undefined")).status).toBe(401);
  });

  it("sans drapeau : rien n'est calculé, et l'absence est signalée", async () => {
    await addMember([JUNE]);
    at(MIDNIGHT_FIVE);
    expect(await (await cron()).json()).toEqual({ decision: "NOT_APPROVED" });
    expect([await run(), await recaps(), await prismaTest.yearRecapSummary.count()]).toEqual([null, [], 0]);
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("le 31/12 des années suivantes : rien, sans signalement", async () => {
    await approveRun();
    at("2027-12-31T23:05:00Z");
    expect(await (await cron()).json()).toEqual({ decision: "OUTSIDE_WINDOW" });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("interrupteur coupé après le drapeau : rien", async () => {
    await addMember([JUNE]);
    await approveRun();
    expect((await setDisabled(true)).status).toBe(200);
    at(MIDNIGHT_FIVE);
    expect(await (await cron()).json()).toEqual({ decision: "DISABLED" });
    expect(await recaps()).toEqual([]);
  });
});

describe("répétition", () => {
  it("lit tout, compte tout, n'écrit aucun récap", async () => {
    await addMember([JUNE]);
    await addMember([IN_2025]);
    await addMember([]);
    await addMember([JUNE], { banned: true });
    const response = await rehearse();
    expect(await response.json()).toMatchObject({ status: "DONE", season: 1, locker: 1, empty: 1, errors: 0, written: 0 });
    expect([await recaps(), await prismaTest.yearRecapSummary.count()]).toEqual([[], 0]);
    expect(await run()).toMatchObject({ rehearsalCommit: "commit-en-ligne", approvedAt: null, startedAt: null, disabled: false });
  });

  it("tourne dans une transaction que Postgres refuse en écriture", async () => {
    await addMember([JUNE]);
    // Une écriture glissée dans le calcul doit être refusée par la base elle-même.
    const { withReadOnly } = await import("@/lib/recap/run");
    await expect(withReadOnly((db) => db.yearRecapSummary.create({ data: { year: 2026, publicData: {}, internal: {} } }))).rejects.toThrow(/read-only/);
  });

  it("donne une durée estimée et compte les erreurs sans s'arrêter", async () => {
    await addMember([JUNE]);
    await addMember([JUNE]);
    vi.mocked(compute.computeRecap).mockImplementationOnce(() => { throw new Error("panne"); });
    const body = await (await rehearse()).json();
    expect(body).toMatchObject({ season: 1, errors: 1 });
    expect(reportError).not.toHaveBeenCalled();
    expect(body.estimatedMs).toBeGreaterThanOrEqual(body.durationMs);
    expect((await approve()).status).toBe(409);
  });

  it("une nouvelle répétition retire le drapeau", async () => {
    await approveRun();
    expect((await run())?.approvedAt).not.toBeNull();
    await rehearse();
    expect((await run())?.approvedAt).toBeNull();
  });

  it("refusée pendant le calcul, et dès l'ouverture", async () => {
    await approveRun();
    at(MIDNIGHT_FIVE);
    await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { status: "RUNNING", startedAt: new Date(MIDNIGHT_FIVE) } });
    expect((await rehearse()).status).toBe(409);
    await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { status: "FAILED" } });
    at("2027-01-04T00:00:00+01:00");
    expect((await rehearse()).status).toBe(409);
    expect(await run()).toMatchObject({ rehearsalCommit: "commit-en-ligne" });
  });

  it.each(["FAILED", "STOPPED", "DONE"])("après %s : nouvelle répétition du code corrigé, sans relancer le cron", async (status) => {
    await addMember([JUNE]);
    await approveRun();
    const startedAt = new Date(MIDNIGHT_FIVE);
    await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { status, startedAt } });
    at("2027-01-01T00:30:00+01:00");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "correctif");
    expect((await rehearse()).status).toBe(200);
    expect(await run()).toMatchObject({ rehearsalCommit: "correctif", approvedAt: null, status, startedAt });
    expect((await approve()).status).toBe(409);
    expect(await (await cron()).json()).toEqual({ decision: "ALREADY_STARTED" });
    expect(await recaps()).toEqual([]);
  });
});

describe("calcul", () => {
  it("résumé et récaps écrits, aucun id ni pseudo dans le résultat", async () => {
    const member = await addMember([JUNE, JUNE, JUNE]);
    await addMember([IN_2025]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    expect(await (await cron()).json()).toMatchObject({ decision: "RUN", status: "DONE" });
    const saved = await run();
    expect(saved).toMatchObject({ status: "DONE", result: { season: 1, locker: 1, written: 2, errors: 0 } });
    expect(JSON.stringify(saved?.result)).not.toMatch(new RegExp(`${member.id}|${member.username}|@`));
    const rows = await recaps();
    expect(rows.map((r) => r.kind).sort()).toEqual(["LOCKER", "SEASON"]);
    for (const row of rows) expect(recapDataSchema.safeParse(row.data).error).toBeUndefined();
    const summary = await prismaTest.yearRecapSummary.findUniqueOrThrow({ where: { year: 2026 } });
    expect(recapPublicSummarySchema.safeParse(summary.publicData).error).toBeUndefined();
    expect(recapInternalSchema.parse(summary.internal)).toMatchObject({ additions: { "3": 1 } });
  });

  it("31/12 à 23h59 compte, 1er janvier à 0h00 ne compte pas", async () => {
    const late = await addMember([LAST_MINUTE]);
    const both = await addMember([LAST_MINUTE, NEW_YEAR]);
    const next = await addMember([NEW_YEAR]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    await cron();
    const rows = new Map((await recaps()).map((r) => [r.userId, r]));
    expect(rows.get(late.id)).toMatchObject({ kind: "SEASON", jerseyCount: 1 });
    expect(rows.get(both.id)).toMatchObject({ kind: "SEASON", jerseyCount: 1 });
    expect(rows.get(next.id)).toMatchObject({ kind: "LOCKER" });
    const summary = await prismaTest.yearRecapSummary.findUniqueOrThrow({ where: { year: 2026 } });
    expect(recapInternalSchema.parse(summary.internal).additions).toEqual({ "1": 2 });
  });

  it("admins : un récap, mais jamais comptés dans la référence", async () => {
    await addMember([JUNE], { role: "superadmin" });
    await addMember([JUNE]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    await cron();
    expect(await recaps()).toHaveLength(2);
    const summary = await prismaTest.yearRecapSummary.findUniqueOrThrow({ where: { year: 2026 } });
    expect(recapInternalSchema.parse(summary.internal).additions).toEqual({ "1": 1 });
  });

  it("deux appels simultanés : un seul calcul", async () => {
    await addMember([JUNE]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    vi.mocked(compute.computeRecap).mockClear();
    const decisions = (await Promise.all([cron(), cron()].map(async (r) => (await r).json()))).map((b) => b.decision).sort();
    expect(decisions).toEqual(["ALREADY_STARTED", "RUN"]);
    expect(compute.computeRecap).toHaveBeenCalledOnce();
  });

  it.each(["DONE", "FAILED", "STOPPED", "RUNNING"])("nouvel appel du cron après %s : rien", async (status) => {
    await approveRun();
    await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { status, startedAt: new Date(MIDNIGHT_FIVE) } });
    at(MIDNIGHT_FIVE);
    expect(await (await cron()).json()).toEqual({ decision: "ALREADY_STARTED" });
    expect((await run())?.status).toBe(status);
  });

  it("une erreur sur un membre : les autres sont écrits, statut FAILED, erreur signalée", async () => {
    await addMember([JUNE]);
    await addMember([JUNE]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    vi.mocked(compute.computeRecap).mockImplementationOnce(() => { throw new Error("panne"); });
    await cron();
    expect(await run()).toMatchObject({ status: "FAILED", result: { written: 1, errors: 1 } });
    expect(await recaps()).toHaveLength(1);
    expect(reportError).toHaveBeenCalled();
  });
});

describe("coupure et reprise", () => {
  /** 3 membres, lots de 1 : le calcul s'arrête après le premier. */
  async function interrupted() {
    for (let i = 0; i < 3; i++) await addMember([JUNE]);
    at(MIDNIGHT_FIVE);
    let checks = 0;
    // Relu avant le résumé, puis avant chaque lot.
    const result = await runYearRecap({ shouldStop: async () => ++checks > 2, batchSize: 1 });
    expect(result).toMatchObject({ status: "STOPPED", written: 1 });
    return (await recaps())[0];
  }

  it("la reprise ajoute seulement ce qui manque, sans doublon ni recalcul", async () => {
    const first = await interrupted();
    const summary = await prismaTest.yearRecapSummary.findUniqueOrThrow({ where: { year: 2026 } });
    // Un ajout de janvier ne doit rien changer au résumé déjà figé.
    await addMember([NEW_YEAR]);
    vi.mocked(compute.computeRecap).mockClear();
    at(MORNING);
    expect(await catchUpYearRecap()).toMatchObject({ status: "DONE", skipped: 1, written: 3 });
    expect(compute.computeRecap).toHaveBeenCalledTimes(3);
    const rows = await recaps();
    expect([rows.length, new Set(rows.map((r) => r.userId)).size]).toEqual([4, 4]);
    expect(rows.find((r) => r.id === first.id)).toEqual(first);
    expect(await prismaTest.yearRecapSummary.findUniqueOrThrow({ where: { year: 2026 } })).toEqual(summary);

    expect(await catchUpYearRecap()).toMatchObject({ status: "DONE", skipped: 4, written: 0 });
  });

  it("« Couper » pendant le calcul : les lots écrits restent, statut STOPPED", async () => {
    for (let i = 0; i < 51; i++) await addMember([JUNE]);
    await approveRun();
    at(MIDNIGHT_FIVE);
    const actual = await vi.importActual<typeof import("@/lib/recap/compute")>("@/lib/recap/compute");
    let calls = 0;
    vi.mocked(compute.computeRecap).mockImplementation((...args) => {
      // Coupure demandée pendant le premier lot.
      if (++calls === 1) pending = prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { disabled: true } }).then(() => undefined);
      return actual.computeRecap(...args);
    });
    let pending: Promise<void> = Promise.resolve();
    expect(await (await cron()).json()).toMatchObject({ status: "STOPPED" });
    await pending;
    vi.mocked(compute.computeRecap).mockImplementation(actual.computeRecap);
    expect([(await run())?.status, await prismaTest.yearRecap.count()]).toEqual(["STOPPED", 50]);

    // Coupé : la reprise est refusée tant que l'interrupteur n'est pas rétabli.
    at(MORNING);
    await expect(catchUpYearRecap()).rejects.toThrow(/interrupteur/i);
    await setDisabled(false);
    expect(await catchUpYearRecap()).toMatchObject({ status: "DONE", written: 1, skipped: 50 });
  });

  it("le cron n'a jamais tourné : la reprise fait tout", async () => {
    await addMember([JUNE]);
    at(MORNING);
    expect(await catchUpYearRecap()).toMatchObject({ status: "DONE", written: 1 });
    expect(await run()).toMatchObject({ status: "DONE" });
  });

  it("refus d'écrire 1 ms avant minuit, ou pendant un calcul de moins de 10 min", async () => {
    await addMember([JUNE]);
    at(new Date(NEW_YEAR.getTime() - 1));
    await expect(catchUpYearRecap()).rejects.toThrow(/1er janvier/);
    await prismaTest.yearRecapRun.create({ data: { year: 2026, status: "RUNNING", startedAt: new Date(MIDNIGHT_FIVE) } });
    at("2027-01-01T00:14:00+01:00");
    await expect(catchUpYearRecap()).rejects.toThrow(/en cours/);
    expect(await recaps()).toEqual([]);
    at("2027-01-01T00:15:01+01:00");
    expect(await catchUpYearRecap()).toMatchObject({ status: "DONE", written: 1 });
  });

  it("deux reprises simultanées : une seule passe", async () => {
    await addMember([JUNE]);
    at(MORNING);
    const results = await Promise.allSettled([catchUpYearRecap(), catchUpYearRecap()]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await recaps()).toHaveLength(1);
  });

  it("--recompute : mêmes lignes réécrites, sans ajout de 2027, refusé dès l'ouverture", async () => {
    const user = await addMember([JUNE]);
    at(MORNING);
    await catchUpYearRecap();
    const [before] = await recaps();
    await prismaTest.yearRecap.update({ where: { id: before.id }, data: { jerseyCount: 99 } });
    await prismaTest.userJersey.create({ data: { userId: user.id, jerseyId: jerseyIds[1], condition: "GOOD", createdAt: NEW_YEAR } });
    expect(await catchUpYearRecap({ recompute: true })).toMatchObject({ status: "DONE", written: 1, skipped: 0 });
    expect(await recaps()).toMatchObject([{ id: before.id, jerseyCount: 1, kind: "SEASON" }]);
    at("2027-01-04T00:00:00+01:00");
    await expect(catchUpYearRecap({ recompute: true })).rejects.toThrow(/ouverture/);
  });
});

describe("routes admin", () => {
  const routes = [["rehearse", () => rehearse()], ["approve", () => approve()], ["disable", () => setDisabled(true)]] as const;

  it.each(routes)("%s : réservée au superadmin", async (_, call) => {
    vi.mocked(requireRole).mockResolvedValue({ error: new Response(null, { status: 403 }), session: null } as never);
    expect((await call()).status).toBe(403);
    expect(requireRole).toHaveBeenLastCalledWith(["superadmin"]);
    expect(await run()).toBeNull();
  });

  it.each(routes)("%s : 429", async (_, call) => {
    vi.mocked(checkRateLimit).mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await call()).status).toBe(429);
    expect(await run()).toBeNull();
  });

  it("autoriser sans répétition : 409 et aucun drapeau", async () => {
    const response = await approve();
    expect([response.status, (await response.json()).blockers]).toEqual([409, ["NO_REHEARSAL"]]);
    expect((await run())?.approvedAt ?? null).toBeNull();
  });

  it("couper retire le drapeau, rétablir ne le remet pas", async () => {
    await approveRun();
    await setDisabled(true);
    expect(await run()).toMatchObject({ disabled: true, approvedAt: null });
    expect((await approve()).status).toBe(409);
    await setDisabled(false);
    expect(await run()).toMatchObject({ disabled: false, approvedAt: null });
  });

  it("corps invalide : 400", async () => {
    expect((await setDisabled("oui")).status).toBe(400);
  });
});
