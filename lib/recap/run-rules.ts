import { z } from "zod";
import { RECAP_OPENS_AT, SEASON_END } from "./window";

/**
 * Conditions du calcul automatique (décision du 15/12 : rien à faire à la main). Pur : les états
 * viennent de `YearRecapRun`. Rien ne tourne sans l'armement de Nathan (`approvedAt`), posé une fois
 * pour les trois envois, et l'interrupteur (`disabled`) l'emporte toujours.
 */

const HOUR = 60 * 60 * 1000;
export const RUN_WINDOW_END = new Date(SEASON_END.getTime() + HOUR);
/** Répétition automatique : cron du 31/12 à 23h (Paris), acceptée de 22h30 à minuit. */
export const REHEARSAL_WINDOW_START = new Date("2026-12-31T21:30:00Z");
/** Le calcul de 0h05 ne se fie qu'à une répétition récente. */
export const REHEARSAL_MAX_AGE_MS = 2 * HOUR;
/** Reprise automatique : crons des 1/01, 2/01 et 3/01 à 6h (Paris), acceptée dès 5h30. */
export const CATCH_UP_WINDOW_START = new Date("2027-01-01T04:30:00Z");
/** Dernière reprise automatique, le 3/01 : après elle, seule une intervention complète le calcul. */
export const LAST_CATCH_UP_FROM = new Date("2027-01-02T23:00:00Z");
/** Armement possible jusqu'à la fin de la fenêtre du push du 4/01 (14h à Paris). */
export const ARM_DEADLINE = new Date("2027-01-04T13:00:00Z");
/** Les cotes doivent venir du cron `market-value` du 31/12 : sinon, alerte (pas de blocage). */
export const PRICES_FROM = new Date("2026-12-31T00:00:00Z");
/** Moitié de la limite de 300 s d'une fonction Vercel. */
export const MAX_ESTIMATED_MS = 150_000;
/** Au-delà, un calcul resté `RUNNING` a été coupé par Vercel (300 s au plus). */
export const STALE_RUN_MS = 10 * 60 * 1000;

export interface RunRow {
  rehearsedAt: Date | null;
  rehearsal: unknown;
  /** Armement des envois automatiques par Nathan (colonne historique du drapeau). */
  approvedAt: Date | null;
  disabled: boolean;
  startedAt: Date | null;
  status: string | null;
}

const rehearsalSchema = z.object({ errors: z.number(), estimatedMs: z.number() });

export type RehearsalDecision = "RUN" | "OUTSIDE_WINDOW" | "NOT_ARMED" | "DISABLED" | "ALREADY_STARTED";

/** Répétition automatique du 31/12. */
export function rehearsalDecision(run: RunRow | null, now: Date): RehearsalDecision {
  if (now < REHEARSAL_WINDOW_START || now >= SEASON_END) return "OUTSIDE_WINDOW";
  if (run?.disabled) return "DISABLED";
  if (!run?.approvedAt) return "NOT_ARMED";
  if (run.startedAt) return "ALREADY_STARTED";
  return "RUN";
}

export type CronDecision =
  | "RUN" | "OUTSIDE_WINDOW" | "NOT_ARMED" | "DISABLED" | "ALREADY_STARTED"
  | "NO_REHEARSAL" | "REHEARSAL_TOO_OLD" | "REHEARSAL_ERRORS" | "REHEARSAL_TOO_SLOW";

/**
 * Calcul de 0h05 : seulement après une répétition sans erreur, de moins de 2 h, estimée sous 150 s.
 * Aucune condition sur la version déployée (décision du 15/12) : un déploiement d'une autre
 * conversation ne bloque rien.
 */
export function cronDecision(run: RunRow | null, now: Date): CronDecision {
  if (now < SEASON_END || now >= RUN_WINDOW_END) return "OUTSIDE_WINDOW";
  if (run?.startedAt) return "ALREADY_STARTED";
  if (run?.disabled) return "DISABLED";
  if (!run?.approvedAt) return "NOT_ARMED";
  const rehearsal = rehearsalSchema.safeParse(run.rehearsal);
  if (!run.rehearsedAt || !rehearsal.success) return "NO_REHEARSAL";
  if (now.getTime() - run.rehearsedAt.getTime() > REHEARSAL_MAX_AGE_MS) return "REHEARSAL_TOO_OLD";
  if (rehearsal.data.errors > 0) return "REHEARSAL_ERRORS";
  if (rehearsal.data.estimatedMs > MAX_ESTIMATED_MS) return "REHEARSAL_TOO_SLOW";
  return "RUN";
}

export type CatchUpDecision = "RUN" | "OUTSIDE_WINDOW" | "NOT_ARMED" | "DISABLED" | "DONE" | "RUNNING";

/**
 * Reprise automatique : ajoute ce qui manque si le calcul n'a pas tourné, a échoué, a été arrêté puis
 * rétabli, ou a été coupé par Vercel. Jamais de recalcul de ce qui est écrit.
 */
export function catchUpDecision(run: RunRow | null, now: Date): CatchUpDecision {
  if (now < CATCH_UP_WINDOW_START || now >= RECAP_OPENS_AT) return "OUTSIDE_WINDOW";
  if (run?.disabled) return "DISABLED";
  if (!run?.approvedAt) return "NOT_ARMED";
  if (run.status === "DONE") return "DONE";
  const recent = run.startedAt && now.getTime() - run.startedAt.getTime() < STALE_RUN_MS;
  if (run.status === "RUNNING" && recent) return "RUNNING";
  return "RUN";
}

/** Un `RUNNING` plus vieux que 10 min : Vercel a coupé la fonction, sans statut final. */
export function wasCutByVercel(run: RunRow | null, now: Date): boolean {
  return run?.status === "RUNNING" && !!run.startedAt && now.getTime() - run.startedAt.getTime() >= STALE_RUN_MS;
}

/** Push du 4/01 : erreurs tolérées, en pourcentage des récaps écrits (décision du 15/12). */
export const READY_MAX_ERROR_PERCENT = 1;

export type RecapReadiness = "READY" | "RECAP_NOT_DONE" | "NO_RECAPS" | "TOO_MANY_ERRORS";

/**
 * Le push « prête » part si le calcul est allé au bout et que ses erreurs restent sous 1 % des récaps
 * écrits. `errors` vient des totaux du dernier passage (`YearRecapRun.result`) : chaque passage refait
 * les membres en erreur, donc ce sont celles qui restent. Un `FAILED` sans totaux a planté en route.
 */
export function recapReadiness(input: { status: string | null; errors: number | null; recapCount: number }): RecapReadiness {
  const { status, errors, recapCount } = input;
  const finished = status === "DONE" || (status === "FAILED" && errors !== null);
  if (!finished) return "RECAP_NOT_DONE";
  if (recapCount === 0) return "NO_RECAPS";
  const remaining = status === "DONE" ? 0 : (errors ?? 0);
  // Entiers : « sous 1 % » sans arrondi de virgule flottante.
  return remaining * 100 < READY_MAX_ERROR_PERCENT * recapCount ? "READY" : "TOO_MANY_ERRORS";
}

/** Erreurs du dernier passage, lues dans `YearRecapRun.result`. Null si le calcul n'a pas de totaux. */
export function resultErrors(result: unknown): number | null {
  const errors = (result as { errors?: unknown } | null)?.errors;
  return typeof errors === "number" ? errors : null;
}
