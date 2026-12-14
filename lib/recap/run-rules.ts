import { z } from "zod";
import { SEASON_END } from "./window";

/**
 * Conditions du calcul du 1er janvier. Pur : les états viennent de `YearRecapRun`. Rien ne tourne
 * sans le drapeau posé par Nathan (`approvedAt`), et l'interrupteur (`disabled`) l'emporte toujours.
 */

const WINDOW_MS = 60 * 60 * 1000;
export const RUN_WINDOW_END = new Date(SEASON_END.getTime() + WINDOW_MS);
/** 19h à Paris le 31/12 : une répétition plus ancienne n'autorise rien. */
export const REHEARSAL_FROM = new Date("2026-12-31T18:00:00Z");
/** Les cotes doivent venir du cron `market-value` du 31/12. */
export const PRICES_FROM = new Date("2026-12-31T00:00:00Z");
/** Moitié de la limite de 300 s d'une fonction Vercel. */
export const MAX_ESTIMATED_MS = 150_000;
/** Au-delà, un calcul resté `RUNNING` a été coupé par Vercel (300 s au plus). */
export const STALE_RUN_MS = 10 * 60 * 1000;

export interface RunRow {
  rehearsedAt: Date | null;
  rehearsalCommit: string | null;
  rehearsal: unknown;
  approvedAt: Date | null;
  disabled: boolean;
  startedAt: Date | null;
}

const rehearsalSchema = z.object({ errors: z.number(), estimatedMs: z.number() });

export type CronDecision =
  | "RUN" | "OUTSIDE_WINDOW" | "NOT_APPROVED" | "DISABLED" | "ALREADY_STARTED" | "OTHER_COMMIT";

export function cronDecision(run: RunRow | null, now: Date, commit: string | undefined): CronDecision {
  if (now < SEASON_END || now >= RUN_WINDOW_END) return "OUTSIDE_WINDOW";
  if (run?.startedAt) return "ALREADY_STARTED";
  if (run?.disabled) return "DISABLED";
  if (!run?.approvedAt) return "NOT_APPROVED";
  if (!commit || run.rehearsalCommit !== commit) return "OTHER_COMMIT";
  return "RUN";
}

export type ApprovalBlocker =
  | "ALREADY_STARTED" | "WINDOW_PASSED" | "DISABLED" | "NO_REHEARSAL" | "REHEARSAL_TOO_EARLY"
  | "REHEARSAL_ERRORS" | "REHEARSAL_TOO_SLOW" | "OTHER_COMMIT" | "PRICES_OUTDATED";

/** Ce qui empêche d'autoriser le calcul. Vide : le drapeau peut être posé. */
export function approvalBlockers(
  run: RunRow | null,
  { now, commit, pricesAt }: { now: Date; commit: string | undefined; pricesAt: Date | null }
): ApprovalBlocker[] {
  const blockers: ApprovalBlocker[] = [];
  if (run?.startedAt) blockers.push("ALREADY_STARTED");
  if (now >= RUN_WINDOW_END) blockers.push("WINDOW_PASSED");
  if (run?.disabled) blockers.push("DISABLED");
  if (!pricesAt || pricesAt < PRICES_FROM) blockers.push("PRICES_OUTDATED");

  const rehearsal = rehearsalSchema.safeParse(run?.rehearsal);
  if (!run?.rehearsedAt || !rehearsal.success) return [...blockers, "NO_REHEARSAL"];
  if (run.rehearsedAt < REHEARSAL_FROM) blockers.push("REHEARSAL_TOO_EARLY");
  if (rehearsal.data.errors > 0) blockers.push("REHEARSAL_ERRORS");
  if (rehearsal.data.estimatedMs > MAX_ESTIMATED_MS) blockers.push("REHEARSAL_TOO_SLOW");
  if (!commit || run.rehearsalCommit !== commit) blockers.push("OTHER_COMMIT");
  return blockers;
}
