import { apnsConfigured } from "@/lib/push/apns";
import prisma from "@/lib/prisma";
import { reportError } from "@/lib/report-error";
import {
  EMAIL_DAILY_CAP,
  EMAIL_DAILY_MAX,
  campaignDecision,
  campaignDoneKey,
  emailAllowanceToday,
  manualSendRefusal,
  openChannels,
  plannedEmailStart,
  reminderKey,
  runRecapCampaign,
  watchChecks,
  CAMPAIGN_CHANNELS,
  type CampaignDecision,
  type CampaignDeps,
  type CampaignTotals,
  type RecapCampaign,
  type RecapChannel,
  type RecapRecipient,
} from "./reminder";
import { campaignDeps, findRecapRecipients } from "./reminder-send";
import { resultErrors } from "./run-rules";
import { RECAP_YEAR } from "./window";

/**
 * Envois automatiques du récap, décision du 15/12 : e-mails du rappel à 70 par jour (80 au plus si le
 * volume ne tient plus) jusqu'au 29/12,
 * push du rappel le 26/12, push « prête » le 4/01. Plusieurs créneaux par jour, chacun reprenant où le
 * précédent s'est arrêté, puis un contrôle à 15h le dernier jour. Toute anomalie passe par
 * `reportError`, donc par l'e-mail quotidien des erreurs.
 */

/** Temps d'envoi d'un créneau : la fonction est coupée à 300 s. */
export const SEND_BUDGET_MS = 240_000;
/** L'interrupteur est relu tous les 20 comptes (une requête). */
const SWITCH_EVERY = 20;
const KEY_TTL_SECONDS = 60 * 24 * 60 * 60;
/** Refus de Resend qui valent pour toute la journée : on reprend le lendemain. */
const QUOTA_STOPS = new Set(["resend:daily_quota_exceeded", "resend:monthly_quota_exceeded"]);

export interface CampaignStore {
  /** Clés déjà posées parmi celles-ci (un aller-retour par paquet). */
  claimedAmong(keys: string[]): Promise<Set<string>>;
  isDone(key: string): Promise<boolean>;
  markDone(key: string, value: { at: string }): Promise<void>;
  addTotals(key: string, add: Record<string, number>): Promise<void>;
  readTotals(key: string): Promise<Record<string, number>>;
  /** Pose le verrou s'il est libre (expire seul après `seconds`). `true` = pris. */
  lock(key: string, seconds: number): Promise<boolean>;
  unlock(key: string): Promise<void>;
  /** Clés qui commencent par `prefix`. */
  listKeys(prefix: string): Promise<string[]>;
  deleteKeys(keys: string[]): Promise<void>;
}

export const campaignTotalsKey = (campaign: RecapCampaign, channel: RecapChannel) => `recap:${RECAP_YEAR}:${campaign}:${channel}:totals`;
/** E-mails du rappel par jour de Resend (UTC), et `<jour>:quota` quand Resend a refusé ce jour-là. */
export const emailDaysKey = `recap:${RECAP_YEAR}:reminder:email:days`;
/** Un seul passage des e-mails à la fois, cron ou bouton de /admin/recap. */
export const emailLockKey = `recap:${RECAP_YEAR}:reminder:email:lock`;
/** Au-delà de la durée maximale d'une fonction : un passage coupé ne bloque pas le suivant. */
const LOCK_SECONDS = 330;

const CAMPAIGN_LABELS: Record<RecapCampaign, string> = { reminder: "Rappel du récap", ready: "Push du 4/01" };
const CHANNEL_LABELS: Record<`${RecapCampaign}:${RecapChannel}`, string> = {
  "reminder:push": "Rappel push du 26/12",
  "reminder:email": "Rappel par e-mail",
  "ready:push": "Push du 4/01",
  "ready:email": "E-mail du 4/01",
};
const context = (campaign: RecapCampaign) => `recap-auto/${campaign}`;
const sendDay = (now: Date) => now.toISOString().slice(0, 10);
const isDay = (field: string) => /^\d{4}-\d{2}-\d{2}$/.test(field);

/** Upstash : mêmes identifiants que le reste du site. */
export function campaignStore(): CampaignStore {
  const redis = async () => (await import("@/lib/redis")).redis;
  return {
    async claimedAmong(keys) {
      const found = new Set<string>();
      const client = await redis();
      for (let i = 0; i < keys.length; i += 200) {
        const part = keys.slice(i, i + 200);
        const values = await client.mget<unknown[]>(...part);
        values.forEach((value, index) => value !== null && found.add(part[index]));
      }
      return found;
    },
    isDone: async (key) => (await (await redis()).exists(key)) === 1,
    markDone: async (key, value) => void (await (await redis()).set(key, value, { ex: KEY_TTL_SECONDS })),
    async addTotals(key, add) {
      const client = await redis();
      const pipeline = client.pipeline();
      for (const [field, n] of Object.entries(add)) pipeline.hincrby(key, field, n);
      pipeline.expire(key, KEY_TTL_SECONDS);
      await pipeline.exec();
    },
    async readTotals(key) {
      const values = await (await redis()).hgetall<Record<string, number | string>>(key);
      return Object.fromEntries(Object.entries(values ?? {}).map(([field, n]) => [field, Number(n)]));
    },
    lock: async (key, seconds) => (await (await redis()).set(key, 1, { nx: true, ex: seconds })) === "OK",
    unlock: async (key) => void (await (await redis()).del(key)),
    async listKeys(prefix) {
      const client = await redis();
      const found: string[] = [];
      let cursor: string | number = 0;
      do {
        const [next, keys]: [string | number, string[]] = await client.scan(cursor, { match: `${prefix}*`, count: 1000 });
        found.push(...keys);
        cursor = next;
      } while (String(cursor) !== "0");
      return found;
    },
    async deleteKeys(keys) {
      const client = await redis();
      for (let i = 0; i < keys.length; i += 200) await client.del(...keys.slice(i, i + 200));
    },
  };
}

const runRow = () => prisma.yearRecapRun.findUnique({ where: { year: RECAP_YEAR } });

/** Comptes qui attendent encore leur message, dans l'ordre d'envoi. */
async function pendingRecipients(campaign: RecapCampaign, channel: RecapChannel, now: Date, store: CampaignStore): Promise<RecapRecipient[]> {
  const recipients = await findRecapRecipients(campaign, channel, now);
  const claimed = await store.claimedAmong(recipients.map((r) => reminderKey(campaign, channel, r.userId)));
  return recipients.filter((r) => !claimed.has(reminderKey(campaign, channel, r.userId)));
}

/** Plan des e-mails du jour : combien peuvent partir, d'après ce qui attend et ce qui est parti. */
async function emailPlanToday(now: Date, store: CampaignStore, pending: number) {
  const days = await store.readTotals(emailDaysKey);
  const today = sendDay(now);
  const started = Object.entries(days).some(([field, n]) => isDay(field) && n > 0);
  const sentToday = days[today] ?? 0;
  return {
    today,
    quotaHit: (days[`${today}:quota`] ?? 0) > 0,
    allowance: emailAllowanceToday({ now, pending, started, sentToday }),
  };
}

export interface ChannelResult {
  channel: RecapChannel;
  done: boolean;
  sent: number;
  failed: number;
  remaining: number;
  stopped?: string;
  /** E-mails : rien à envoyer aujourd'hui (départ plus tard, plafond atteint ou quota Resend). */
  waiting?: boolean;
  /** E-mails : un autre passage (cron ou bouton) est en cours. */
  busy?: boolean;
}

/** Un créneau du cron. Redis en panne : l'erreur remonte, la route la signale, rien ne part. */
export async function cronRecapCampaign(
  campaign: RecapCampaign,
  options: { now?: Date; deps?: CampaignDeps; store?: CampaignStore; budgetMs?: number } = {}
): Promise<{ decision: CampaignDecision; channels: ChannelResult[] }> {
  const now = options.now ?? new Date();
  const open = openChannels(campaign, now);
  if (open.length === 0) return { decision: "OUTSIDE_WINDOW", channels: [] };

  const store = options.store ?? campaignStore();
  const run = await runRow();
  const recapCount = campaign === "ready" ? await prisma.yearRecap.count({ where: { year: RECAP_YEAR } }) : 0;
  const decision = campaignDecision(
    campaign,
    {
      approvedAt: run?.approvedAt ?? null,
      disabled: run?.disabled ?? false,
      status: run?.status ?? null,
      errors: resultErrors(run?.result ?? null),
      recapCount,
    },
    now
  );
  if (decision !== "SEND") {
    // Interrupteur coupé à dessein : rien à signaler. Non armé : seulement si un envoi était dû.
    if (decision !== "DISABLED" && (decision !== "NOT_ARMED" || (await sendWasDue(campaign, open, now, store)))) {
      await reportError(context(campaign), new Error(`${CAMPAIGN_LABELS[campaign]} bloqué : ${decision}`));
    }
    return { decision, channels: [] };
  }

  const deps = options.deps ?? campaignDeps();
  const { outOfTime, keepGoing } = sendClock(options.budgetMs ?? SEND_BUDGET_MS);

  const channels: ChannelResult[] = [];
  for (const channel of open) {
    const label = CHANNEL_LABELS[`${campaign}:${channel}`];
    if (channel === "push" && !apnsConfigured()) {
      await reportError(context(campaign), new Error(`${label} : APNs non configuré, aucun push`));
      continue;
    }
    const result =
      channel === "email"
        ? await emailPass(now, store, deps, keepGoing)
        : await channelPass(campaign, channel, now, store, deps, keepGoing);
    channels.push(result);
    // Temps écoulé ou interrupteur : le créneau suivant reprend. Un push arrêté (APNs) n'empêche pas les e-mails.
    if (outOfTime()) break;
  }
  return { decision, channels };
}

/** Un passage d'un canal sans plafond (push). */
async function channelPass(
  campaign: RecapCampaign,
  channel: RecapChannel,
  now: Date,
  store: CampaignStore,
  deps: CampaignDeps,
  keepGoing: () => Promise<boolean>
): Promise<ChannelResult> {
  // Recalculé à chaque créneau : un compte inscrit depuis est servi s'il reste des jours.
  const pending = await pendingRecipients(campaign, channel, now, store);
  return finishPass(campaign, channel, now, store, await runRecapCampaign({ campaign, channel, mode: "apply", recipients: pending, deps, keepGoing, now }), "");
}

/**
 * Un passage des e-mails du rappel, par le cron ou par le bouton : plafond du jour (tous passages
 * confondus), clés anti-doublon, un seul passage à la fois.
 */
async function emailPass(now: Date, store: CampaignStore, deps: CampaignDeps, keepGoing: () => Promise<boolean>): Promise<ChannelResult> {
  if (!(await store.lock(emailLockKey, LOCK_SECONDS))) {
    return { channel: "email", done: false, sent: 0, failed: 0, remaining: 0, busy: true };
  }
  try {
    const pending = await pendingRecipients("reminder", "email", now, store);
    const plan = await emailPlanToday(now, store, pending.length);
    if (plan.quotaHit || plan.allowance === 0) {
      return { channel: "email", done: pending.length === 0, sent: 0, failed: 0, remaining: pending.length, waiting: true };
    }
    const today = plan.today;
    // Compté à la pose de la clé, avant l'envoi : une fonction coupée ne fait pas dépasser le plafond.
    const counted: CampaignDeps = {
      ...deps,
      claim: async (key) => {
        const claimed = await deps.claim(key);
        if (claimed) await store.addTotals(emailDaysKey, { [today]: 1 });
        return claimed;
      },
      release: async (key) => {
        await deps.release(key);
        await store.addTotals(emailDaysKey, { [today]: -1 });
      },
    };
    const totals = await runRecapCampaign({
      campaign: "reminder",
      channel: "email",
      mode: "apply",
      recipients: pending,
      deps: counted,
      keepGoing,
      limit: plan.allowance,
      now,
    });
    return await finishPass("reminder", "email", now, store, totals, today);
  } finally {
    await store.unlock(emailLockKey);
  }
}

async function finishPass(
  campaign: RecapCampaign,
  channel: RecapChannel,
  now: Date,
  store: CampaignStore,
  totals: CampaignTotals,
  today: string
): Promise<ChannelResult> {
  await store.addTotals(campaignTotalsKey(campaign, channel), {
    sent: totals.sent,
    failed: totals.failed,
    removed: totals.devices?.removed ?? 0,
  });
  await reportChannel(campaign, channel, totals, store, today);
  const done = !totals.stopped && totals.remaining === 0;
  if (done) await store.markDone(campaignDoneKey(campaign, channel), { at: now.toISOString() });
  return { channel, done, sent: totals.sent, failed: totals.failed, remaining: totals.remaining, stopped: totals.stopped };
}

export type ManualSendRefusal = "NOT_ARMED" | "DISABLED" | "OUTSIDE_HOURS" | "BUSY";

/**
 * Bouton « Envoyer les e-mails du jour maintenant » (/admin/recap) : même passage que le cron, même
 * plafond du jour, mêmes clés. Refusé si l'automatique est coupé ou non armé, hors de 9h-21h (Paris),
 * ou pendant un autre passage.
 */
export async function sendRecapEmailsNow(
  options: { now?: Date; deps?: CampaignDeps; store?: CampaignStore; budgetMs?: number } = {}
): Promise<{ refused: ManualSendRefusal } | { result: ChannelResult }> {
  const now = options.now ?? new Date();
  const run = await runRow();
  const refusal = manualSendRefusal({ approvedAt: run?.approvedAt ?? null, disabled: run?.disabled ?? false }, now);
  if (refusal) return { refused: refusal };
  const store = options.store ?? campaignStore();
  const { keepGoing } = sendClock(options.budgetMs ?? SEND_BUDGET_MS);
  const result = await emailPass(now, store, options.deps ?? campaignDeps(), keepGoing);
  return result.busy ? { refused: "BUSY" } : { result };
}

/** Temps d'envoi et interrupteur, relu tous les 20 comptes. */
function sendClock(budgetMs: number) {
  // Horloge monotone : `Date` est simulée dans les tests.
  const start = performance.now();
  let checks = 0;
  let switchedOff = false;
  const outOfTime = () => switchedOff || performance.now() - start >= budgetMs;
  const keepGoing = async () => {
    if (outOfTime()) return false;
    if (++checks % SWITCH_EVERY === 0) switchedOff = (await runRow())?.disabled ?? false;
    return !switchedOff;
  };
  return { outOfTime, keepGoing };
}

export interface UnsentReport {
  /** Jour de Resend (UTC) dont le compteur est remis à zéro. */
  day: string;
  /** Totaux du cron : e-mails acceptés par Resend et échecs, tous passages confondus. */
  sent: number;
  failed: number;
  dayCount: number;
  /** Comptes dont la clé anti-doublon est posée. */
  claimed: number;
  /** Remise à servir permise : Resend n'a accepté aucun e-mail du rappel. */
  allowed: boolean;
  released: number;
}

/**
 * Incident du 16/12 : un refus de Resend (domaine perdu) a marqué des comptes sans e-mail. Bilan, et
 * avec `apply` remise à servir : clés retirées, compteur du jour et échecs remis à zéro. Permise
 * seulement si le total `sent` du cron vaut 0 : aucun de ces comptes n'a pu recevoir l'e-mail.
 */
export async function releaseUnsentEmails(
  options: { apply: boolean; now?: Date; store?: CampaignStore }
): Promise<UnsentReport | { refused: "BUSY" }> {
  const store = options.store ?? campaignStore();
  const day = sendDay(options.now ?? new Date());
  if (options.apply && !(await store.lock(emailLockKey, LOCK_SECONDS))) return { refused: "BUSY" };
  try {
    const totals = await store.readTotals(campaignTotalsKey("reminder", "email"));
    const days = await store.readTotals(emailDaysKey);
    const prefix = `recap:${RECAP_YEAR}:reminder:email:`;
    const claims = (await store.listKeys(prefix)).filter((key) => !/:(days|totals|done|lock)$/.test(key) && !key.slice(prefix.length).includes(":"));
    const sent = totals.sent ?? 0;
    const report: UnsentReport = {
      day,
      sent,
      failed: totals.failed ?? 0,
      dayCount: days[day] ?? 0,
      claimed: claims.length,
      allowed: sent === 0,
      released: 0,
    };
    if (!options.apply || !report.allowed || claims.length === 0) return report;
    await store.deleteKeys(claims);
    await store.addTotals(emailDaysKey, { [day]: -report.dayCount });
    await store.addTotals(campaignTotalsKey("reminder", "email"), { failed: -report.failed });
    return { ...report, released: claims.length };
  } finally {
    if (options.apply) await store.unlock(emailLockKey);
  }
}

async function reportChannel(campaign: RecapCampaign, channel: RecapChannel, totals: CampaignTotals, store: CampaignStore, today: string) {
  const label = CHANNEL_LABELS[`${campaign}:${channel}`];
  if (totals.failed > 0) {
    const codes = Object.entries(totals.errors).map(([code, n]) => `${code} ${n}`).join(", ");
    await reportError(context(campaign), new Error(`${label} : ${totals.failed} échecs (${codes})`));
  }
  if (!totals.stopped) return;
  if (channel === "email" && QUOTA_STOPS.has(totals.stopped)) {
    // Plus aucun essai ce jour-là : le compte refusé n'est pas marqué, il part le lendemain.
    await store.addTotals(emailDaysKey, { [`${today}:quota`]: 1 });
    await reportError(context(campaign), new Error(`${label} : quota Resend atteint (${totals.stopped}), reprise demain`));
    return;
  }
  await reportError(context(campaign), new Error(`${label} arrêté : ${totals.stopped}`));
}

/** Non armé : à signaler le jour du push, ou un jour où des e-mails auraient dû partir. */
async function sendWasDue(campaign: RecapCampaign, open: RecapChannel[], now: Date, store: CampaignStore): Promise<boolean> {
  if (open.includes("push")) return true;
  const pending = await pendingRecipients(campaign, "email", now, store);
  return (await emailPlanToday(now, store, pending.length)).allowance > 0;
}

/**
 * Contrôle de 15h, le dernier jour de chaque envoi. Push : il doit être terminé. E-mails : un compte
 * encore en attente le 29/12 ne recevra pas le rappel.
 */
export async function cronRecapWatch(options: { now?: Date; store?: CampaignStore } = {}): Promise<{ missing: string[] }> {
  const now = options.now ?? new Date();
  const checks = watchChecks(now);
  if (checks.length === 0 || (await runRow())?.disabled) return { missing: [] };
  const store = options.store ?? campaignStore();
  const missing: string[] = [];
  for (const { campaign, channel } of checks) {
    const label = CHANNEL_LABELS[`${campaign}:${channel}`];
    if (channel === "email") {
      const pending = (await pendingRecipients(campaign, channel, now, store)).length;
      if (pending === 0) continue;
      missing.push(`${campaign}:${channel}`);
      await reportError("recap-auto/watch", new Error(`${label} : ${pending} comptes non servis le 29/12, dernier jour d'envoi`));
      continue;
    }
    if (await store.isDone(campaignDoneKey(campaign, channel))) continue;
    missing.push(`${campaign}:${channel}`);
    await reportError("recap-auto/watch", new Error(`${label} non terminé`));
  }
  return { missing };
}

export interface EmailStatus {
  /** Comptes qui attendent le rappel par e-mail. */
  pending: number;
  /** Jour de départ prévu et surplus qui ne tiendrait pas avant la fin du 29/12. */
  plan: { day: string; overflow: number } | null;
  /** E-mails partis par jour. */
  days: Record<string, number>;
  cap: number;
  max: number;
}

export interface CampaignStatus {
  channels: Partial<Record<`${RecapCampaign}:${RecapChannel}`, { done: boolean; totals: Record<string, number> }>>;
  email: EmailStatus;
}

/** État lu par /admin/recap. Null si Redis ou la base ne répondent pas. */
export async function readCampaignStatus(store: CampaignStore = campaignStore(), now: Date = new Date()): Promise<CampaignStatus | null> {
  try {
    const channels: CampaignStatus["channels"] = {};
    for (const campaign of ["reminder", "ready"] as const) {
      for (const channel of CAMPAIGN_CHANNELS[campaign]) {
        channels[`${campaign}:${channel}`] = {
          done: await store.isDone(campaignDoneKey(campaign, channel)),
          totals: await store.readTotals(campaignTotalsKey(campaign, channel)),
        };
      }
    }
    const pending = (await pendingRecipients("reminder", "email", now, store)).length;
    const days = await store.readTotals(emailDaysKey);
    const started = Object.entries(days).some(([field, n]) => isDay(field) && n > 0);
    return {
      channels,
      email: {
        pending,
        plan: started ? null : plannedEmailStart(pending, now),
        days: Object.fromEntries(Object.entries(days).filter(([field]) => isDay(field))),
        cap: EMAIL_DAILY_CAP,
        max: EMAIL_DAILY_MAX,
      },
    };
  } catch {
    return null;
  }
}
