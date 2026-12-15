import { Prisma } from "@prisma/client";
import { getRatesToEur } from "@/lib/fx";
import { loadValuationContext } from "@/lib/market-value/valuation-context";
import prisma from "@/lib/prisma";
import { reportError } from "@/lib/report-error";
import type { RecapProfileKey } from "@/types/recap";
import { computeRecap } from "./compute";
import { MIN_GROUP_SIZE } from "./config";
import { loadRecapCutouts } from "./cutouts";
import type { RecapDb } from "./db";
import { JERSEY_SELECT, RECAP_BATCH_SIZE, loadRecapMembers, toRecapJersey } from "./load";
import { chunk } from "./load-helpers";
import {
  STALE_RUN_MS,
  approvalBlockers,
  cronDecision,
  type ApprovalBlocker,
  type CronDecision,
} from "./run-rules";
import { recapInternalSchema, recapPublicSummarySchema } from "./schema";
import { buildSummary } from "./summary";
import type { RecapInternal, RecapMember } from "./types";
import { RECAP_OPENS_AT, RECAP_YEAR, SEASON_END, SEASON_START } from "./window";

/**
 * Calcul de tous les récaps. Un seul chemin pour la répétition (`dryRun`, lecture seule), le cron du
 * 1er janvier et la reprise. Reprenable : le résumé figé et les récaps déjà écrits ne sont jamais
 * recalculés, et la contrainte unique (membre, année) interdit les doublons.
 */

const ADMIN_ROLES = ["admin", "superadmin"];
/** Écriture d'un lot de 50, non mesurable pendant une répétition : estimation large. */
const WRITE_MS_PER_BATCH = 500;
const TRANSACTION_TIMEOUT_MS = 280_000;
const runKey = { year: RECAP_YEAR };

export type RunStatus = "DONE" | "FAILED" | "STOPPED";

/** Totaux seulement : ni id, ni pseudo, ni groupe de moins de 5 membres. */
export interface RunTotals {
  status: RunStatus;
  /** Récaps calculés à ce passage. */
  season: number;
  locker: number;
  /** Comptes sans maillot : pas de récap. */
  empty: number;
  errors: number;
  written: number;
  /** Déjà en base, pas recalculés. */
  skipped: number;
  profiles: Partial<Record<RecapProfileKey, number>>;
  /** Lignes par classement de la page publique ; 0 : masqué. Null si le résumé existait déjà. */
  rankings: { mostAdded: number; topRated: number; topClubs: number; topValues: number } | null;
  durationMs: number;
  estimatedMs: number;
}

export interface RunOptions {
  dryRun?: boolean;
  /** Recalcule aussi ce qui est écrit. Seulement pour corriger une erreur, avant l'ouverture. */
  recompute?: boolean;
  /** Interrupteur, relu avant le résumé et avant chaque lot. */
  shouldStop?: () => Promise<boolean>;
  batchSize?: number;
}

type Summary = ReturnType<typeof buildSummary>;

async function computeSummary(db: RecapDb, members: RecapMember[], market: MarketContext): Promise<Summary> {
  const leagues = await db.league.findMany({ select: { id: true, country: true } });
  const ratings = await db.rating.findMany({
    where: {
      createdAt: { gte: SEASON_START, lt: SEASON_END },
      updatedAt: { lt: SEASON_END },
      // Un membre peut noter sans rien posséder : filtré ici, pas d'après `members`.
      user: { banned: false, role: { notIn: ADMIN_ROLES } },
    },
    select: { userId: true, rating: true, createdAt: true, updatedAt: true, jersey: { select: JERSEY_SELECT } },
  });
  const summary = buildSummary({
    members,
    ratings: ratings.map((r) => ({
      ...r,
      rating: Number(r.rating),
      jersey: toRecapJersey(r.jersey, market.cutouts),
    })),
    countries: new Map(leagues.map((l) => [l.id, l.country])),
    marketBase: market.ctx.marketBase,
    marketConfidence: market.ctx.marketConfidence,
  });
  return {
    publicData: recapPublicSummarySchema.parse(summary.publicData),
    internal: recapInternalSchema.parse(summary.internal),
  };
}

interface MarketContext {
  ctx: Awaited<ReturnType<typeof loadValuationContext>>;
  cutouts: Awaited<ReturnType<typeof loadRecapCutouts>>;
}

async function execute(
  db: RecapDb,
  options: RunOptions,
  rates: Awaited<ReturnType<typeof getRatesToEur>>,
  cutouts: MarketContext["cutouts"]
): Promise<RunTotals> {
  const { dryRun = false, recompute = false, shouldStop = async () => false, batchSize = RECAP_BATCH_SIZE } = options;
  // Horloge monotone : `Date` est simulée dans les tests.
  const start = performance.now();
  const totals = { season: 0, locker: 0, empty: 0, errors: 0, written: 0, skipped: 0 };
  const profiles: RunTotals["profiles"] = {};
  let rankings: RunTotals["rankings"] = null;
  let batchCount = 0;

  const finish = (status: RunStatus): RunTotals => {
    const durationMs = Math.round(performance.now() - start);
    return {
      status,
      ...totals,
      // Un profil porté par moins de 5 membres n'est pas montré.
      profiles: Object.fromEntries(Object.entries(profiles).filter(([, n]) => n >= MIN_GROUP_SIZE)),
      rankings,
      durationMs,
      estimatedMs: dryRun ? durationMs + (batchCount + 1) * WRITE_MS_PER_BATCH : durationMs,
    };
  };

  if (await shouldStop()) return finish("STOPPED");

  const users = await db.user.findMany({
    where: { banned: false, collection: { some: {} } },
    select: { id: true, role: true },
    orderBy: { id: "asc" },
  });
  totals.empty = await db.user.count({ where: { banned: false, collection: { none: {} } } });

  const done = new Set(
    recompute
      ? []
      : (await db.yearRecap.findMany({ where: { year: RECAP_YEAR }, select: { userId: true } })).map((r) => r.userId)
  );
  const todo = users.filter((u) => !done.has(u.id));
  totals.skipped = users.length - todo.length;

  const saved = recompute
    ? null
    : await db.yearRecapSummary.findUnique({ where: runKey, select: { internal: true } });
  const eligibleIds = new Set(users.filter((u) => !ADMIN_ROLES.includes(u.role)).map((u) => u.id));

  // Tout est lu avant d'écrire : le résumé et les récaps voient les mêmes collections.
  const members = await loadRecapMembers((saved ? todo : users).map((u) => u.id), cutouts, db);
  const jerseyIds = [...new Set(members.flatMap((m) => m.items.map((i) => i.jersey.jerseyId)))];
  const ctx = await loadValuationContext(jerseyIds, rates, db);

  let reference: RecapInternal;
  if (saved) {
    reference = recapInternalSchema.parse(saved.internal);
  } else {
    const summary = await computeSummary(db, members.filter((m) => eligibleIds.has(m.userId)), { ctx, cutouts });
    reference = summary.internal;
    const { mostAdded, topRated, topClubs, topValues } = summary.publicData;
    rankings = {
      mostAdded: mostAdded?.length ?? 0,
      topRated: topRated?.length ?? 0,
      topClubs: topClubs?.length ?? 0,
      topValues: topValues?.length ?? 0,
    };
    if (!dryRun) {
      const values = { ...summary, computedAt: new Date() };
      await db.yearRecapSummary.upsert({ where: runKey, create: { ...runKey, ...values }, update: recompute ? values : {} });
    }
  }

  const todoIds = new Set(todo.map((u) => u.id));
  const batches = chunk(members.filter((m) => todoIds.has(m.userId) && m.items.length > 0), batchSize);
  batchCount = batches.length;

  let hasReported = false;
  for (const batch of batches) {
    if (await shouldStop()) return finish("STOPPED");

    const rows: Prisma.YearRecapCreateManyInput[] = [];
    for (const member of batch) {
      try {
        const computed = computeRecap(member, reference, ctx);
        if (!computed) continue;
        const { data, jerseyCount } = computed;
        totals[data.kind === "SEASON" ? "season" : "locker"] += 1;
        const profile = data.screens.find((s) => s.type === "profile");
        if (profile) profiles[profile.key] = (profiles[profile.key] ?? 0) + 1;
        rows.push({
          userId: member.userId,
          year: RECAP_YEAR,
          kind: data.kind,
          dataVersion: data.version,
          data: data satisfies Prisma.InputJsonValue,
          jerseyCount,
          computedAt: new Date(),
        });
      } catch (error) {
        // Un récap impossible ne prive pas les autres membres du leur.
        totals.errors += 1;
        // `reportError` écrit en base : une répétition ne laisse l'erreur que dans les logs.
        if (dryRun) console.error("[recap/run member]", error);
        else if (!hasReported) await reportError("recap/run member", error);
        hasReported = true;
      }
    }
    if (dryRun) continue;

    if (recompute) {
      for (const { userId, year, ...values } of rows) {
        await db.yearRecap.upsert({ where: { userId_year: { userId, year } }, create: { userId, year, ...values }, update: values });
      }
      totals.written += rows.length;
    } else {
      totals.written += (await db.yearRecap.createMany({ data: rows, skipDuplicates: true })).count;
    }
  }
  return finish(totals.errors > 0 ? "FAILED" : "DONE");
}

/** Transaction que Postgres refuse en écriture : vérifié avant la moindre lecture. */
export async function withReadOnly<T>(work: (db: RecapDb) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [mode] = await tx.$queryRaw<{ value: string }[]>`SELECT current_setting('transaction_read_only') AS value`;
      if (mode?.value !== "on") throw new Error("La transaction n'est pas en lecture seule");
      return work(tx);
    },
    { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 10_000 }
  );
}

export async function runYearRecap(options: RunOptions = {}): Promise<RunTotals> {
  // Réseau avant la base : la transaction de la répétition n'attend ni R2 ni les taux.
  const cutouts = await loadRecapCutouts();
  const rates = await getRatesToEur();
  return options.dryRun
    ? withReadOnly((db) => execute(db, options, rates, cutouts))
    : execute(prisma, options, rates, cutouts);
}

/** Aucun calcul en cours : jamais lancé, terminé, ou coupé par Vercel depuis plus de 10 min. */
const noCurrentRun = (now: Date): Prisma.YearRecapRunWhereInput => ({
  OR: [
    { startedAt: null },
    { status: { not: "RUNNING" } },
    { startedAt: { lt: new Date(now.getTime() - STALE_RUN_MS) } },
  ],
});

const isDisabled = async () =>
  (await prisma.yearRecapRun.findUnique({ where: runKey, select: { disabled: true } }))?.disabled ?? false;

/** Calcul déjà réservé : écrit toujours un statut final, sauf si la fonction est coupée. */
async function executeClaimed(options: RunOptions): Promise<RunTotals | { status: "FAILED" }> {
  let result: RunTotals | { status: "FAILED" };
  try {
    result = await runYearRecap({ ...options, shouldStop: isDisabled });
    if (result.status !== "DONE") {
      await reportError("recap/run", new Error(`Calcul des récaps terminé avec le statut ${result.status}`));
    }
  } catch (error) {
    await reportError("recap/run", error);
    result = { status: "FAILED" };
  }
  await prisma.yearRecapRun.update({
    where: runKey,
    data: { status: result.status, finishedAt: new Date(), result: { ...result } },
  });
  return result;
}

const commitOnline = () => process.env.VERCEL_GIT_COMMIT_SHA || undefined;

/** Cron du 1er janvier à 0h05 (Paris). */
export async function cronYearRecap(): Promise<{ decision: CronDecision } & Partial<RunTotals>> {
  const now = new Date();
  const commit = commitOnline();
  const run = await prisma.yearRecapRun.findUnique({ where: runKey });
  const decision = cronDecision(run, now, commit);
  if (decision !== "RUN") {
    // Dans la fenêtre, un refus doit se voir dans /admin/errors et le résumé quotidien.
    if (decision !== "OUTSIDE_WINDOW" && decision !== "ALREADY_STARTED") {
      await reportError("recap/run", new Error(`Calcul de 0h05 non lancé : ${decision}`));
    }
    return { decision };
  }
  // Réservation en une requête : deux appels simultanés ne lancent qu'un calcul.
  const claimed = await prisma.yearRecapRun.updateMany({
    where: { ...runKey, approvedAt: { not: null }, disabled: false, startedAt: null, rehearsalCommit: commit },
    data: { startedAt: now, status: "RUNNING" },
  });
  if (claimed.count !== 1) return { decision: "ALREADY_STARTED" };
  return { decision, ...(await executeClaimed({})) };
}

/**
 * Reprise à la main (scripts/recap/compute-recaps.ts --apply) : ajoute ce qui manque, que le cron
 * n'ait pas tourné ou se soit arrêté en route.
 */
export async function catchUpYearRecap({ recompute = false }: { recompute?: boolean } = {}) {
  const now = new Date();
  if (now < SEASON_END) throw new Error("Refusé avant le 1er janvier 2027, 0h00 à Paris.");
  if (recompute && now >= RECAP_OPENS_AT) throw new Error("Recalcul refusé depuis l'ouverture du récap.");

  await prisma.yearRecapRun.createMany({ data: [runKey], skipDuplicates: true });
  if (await isDisabled()) throw new Error("L'interrupteur est coupé : le rétablir dans /admin/recap.");
  const claimed = await prisma.yearRecapRun.updateMany({
    where: { ...runKey, disabled: false, ...noCurrentRun(now) },
    data: { startedAt: now, status: "RUNNING", finishedAt: null },
  });
  if (claimed.count !== 1) throw new Error("Un calcul est en cours depuis moins de 10 minutes.");
  return executeClaimed({ recompute });
}

/**
 * Répétition : même calcul, rien n'est écrit hors de ses totaux. Null pendant un calcul et dès
 * l'ouverture. Possible après un calcul : la reprise n'accepte que le code répété, donc un correctif
 * doit l'être. Le cron, lui, ne repart jamais (`startedAt` reste écrit).
 */
export async function rehearseYearRecap(): Promise<RunTotals | null> {
  const now = new Date();
  if (now >= RECAP_OPENS_AT) return null;
  const reset = { approvedAt: null, rehearsedAt: null, rehearsalCommit: null, rehearsal: Prisma.DbNull };
  await prisma.yearRecapRun.createMany({ data: [runKey], skipDuplicates: true });
  // Le drapeau tombe avant de commencer : une répétition qui échoue n'en laisse aucun.
  const cleared = await prisma.yearRecapRun.updateMany({ where: { ...runKey, ...noCurrentRun(now) }, data: reset });
  if (cleared.count !== 1) return null;

  const totals = await runYearRecap({ dryRun: true });
  await prisma.yearRecapRun.update({
    where: runKey,
    data: { approvedAt: null, rehearsedAt: new Date(), rehearsalCommit: commitOnline() ?? null, rehearsal: { ...totals } },
  });
  return totals;
}

const latestPrices = async () => (await prisma.jerseyMarketValue.aggregate({ _max: { updatedAt: true } }))._max.updatedAt;

/** Pose le drapeau. Renvoie ce qui l'empêche, ou une liste vide. */
export async function approveYearRecap(): Promise<ApprovalBlocker[]> {
  const now = new Date();
  const commit = commitOnline();
  const run = await prisma.yearRecapRun.findUnique({ where: runKey });
  const blockers = approvalBlockers(run, { now, commit, pricesAt: await latestPrices() });
  if (blockers.length > 0 || !run) return blockers;
  // Même répétition que celle vérifiée, et rien de coupé ni lancé entre-temps.
  const approved = await prisma.yearRecapRun.updateMany({
    where: { ...runKey, disabled: false, startedAt: null, rehearsedAt: run.rehearsedAt },
    data: { approvedAt: now },
  });
  return approved.count === 1 ? [] : ["NO_REHEARSAL"];
}

/** Interrupteur. Couper retire aussi le drapeau ; rétablir ne le remet pas. */
export async function setYearRecapDisabled(disabled: boolean): Promise<void> {
  const data = disabled ? { disabled, approvedAt: null } : { disabled };
  await prisma.yearRecapRun.upsert({ where: runKey, create: { ...runKey, ...data }, update: data });
}

/** État affiché par /admin/recap. */
export async function getYearRecapState() {
  const run = await prisma.yearRecapRun.findUnique({ where: runKey });
  const pricesAt = await latestPrices();
  const kinds = await prisma.yearRecap.groupBy({ by: ["kind"], where: runKey, _count: { _all: true } });
  const commit = commitOnline();
  const saved = (kind: string) => kinds.find((k) => k.kind === kind)?._count._all ?? 0;
  return {
    run,
    pricesAt,
    commit: commit ?? null,
    blockers: approvalBlockers(run, { now: new Date(), commit, pricesAt }),
    saved: { season: saved("SEASON"), locker: saved("LOCKER") },
  };
}
