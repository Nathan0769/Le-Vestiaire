import { defaultLocale, isLocale, type Locale } from "@/i18n/locales";
import { buildRecapPushMessage, type RecapPushKey } from "@/lib/push/messages";
import { dueReminderStep } from "@/lib/reminders";
import { buildRecapReminderEmail, type RecapReminderMessage } from "./reminder-email";
import { recapReadiness, type RecapReadiness } from "./run-rules";
import { RECAP_YEAR } from "./window";

/**
 * Messages du récap (spec §13) : rappel par e-mail (70 par jour, jusqu'au 29/12) et par push (26/12),
 * push « prête » du 4/01. Envoyés par les crons (messages-cron.ts) ; le script local
 * (scripts/recap/send-reminder.ts) sert aux simulations et aux essais. Ce fichier ne lit ni la base ni
 * Redis : voir reminder-send.ts.
 */

export type { RecapReminderMessage };
export type RecapCampaign = "reminder" | "ready";
export type RecapChannel = "email" | "push";
/** `test` : un seul compte, sans clé anti-doublon. `apply` : envoi réel. */
export type CampaignMode = "simulation" | "test" | "apply";

export interface RecapDevice {
  token: string;
  environment: string | null;
  locale: string | null;
}

export interface RecapRecipient {
  userId: string;
  message: RecapReminderMessage;
  /** Langue du compte, pour l'e-mail. Le push suit la langue de chaque appareil. */
  locale: Locale;
  email?: string;
  devices: RecapDevice[];
}

/**
 * Envoi refusé avant de partir (quota, clé d'API, limite de débit) : rien n'est parti, la clé du compte
 * est libérée et la campagne s'arrête. Un créneau suivant reprendra.
 */
export class CampaignStop extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CampaignStop";
  }
}

/**
 * Refus propre à l'adresse (adresse invalide, destinataire refusé) : seul échec qui laisse le compte
 * marqué. Toute autre erreur arrête l'envoi sans marquer (incident du 16/12 : domaine Resend perdu).
 */
export class AddressRefusedError extends Error {
  constructor(code: string) {
    super(code);
    this.name = "AddressRefusedError";
  }
}

export interface CampaignDeps {
  /** Pose la clé si elle n'existe pas. `true` = clé nouvelle. Lève une erreur si Redis est en panne. */
  claim(key: string): Promise<boolean>;
  /** Retire la clé d'un envoi qui n'est sûrement pas parti. */
  release(key: string): Promise<void>;
  /**
   * Lève `AddressRefusedError` pour un refus propre à l'adresse, `CampaignStop` pour tout le reste
   * (code `resend:<name> <statut HTTP>`, sans adresse). La clé d'idempotence
   * empêche Resend d'envoyer deux fois en 24 h ; absente pour un essai.
   */
  sendEmail(to: string, mail: { subject: string; html: string; unsubscribeUrl: string }, idempotencyKey: string | undefined): Promise<void>;
  sendPush(
    token: string,
    message: { title: string; body: string },
    environment: string | null
  ): Promise<{ ok: boolean; invalid: boolean; status: number; reason?: string }>;
  removeTokens(tokens: string[]): Promise<void>;
  /** Entre deux comptes, selon le débit permis par le canal. */
  pause(channel: RecapChannel): Promise<void>;
}

export interface CampaignTotals {
  campaign: RecapCampaign;
  channel: RecapChannel;
  mode: CampaignMode;
  accounts: number;
  byMessage: Partial<Record<RecapReminderMessage, number>>;
  /** Langue des e-mails, ou des appareils pour le push. */
  byLocale: Partial<Record<Locale, number>>;
  /** Comptes touchés (au moins un appareil pour le push). */
  sent: number;
  alreadySent: number;
  failed: number;
  /** Comptes non traités : limite de temps, interrupteur ou arrêt. Un créneau suivant les reprend. */
  remaining: number;
  /** Code de l'arrêt (quota, clé refusée…), absent si la campagne a pu continuer. */
  stopped?: string;
  devices?: { sent: number; failed: number; removed: number };
  /** Codes d'erreur seulement : ni adresse, ni id, ni pseudo. */
  errors: Record<string, number>;
}

/** Envoi de secours par script (push seulement), en journée ce jour-là. */
const CAMPAIGN_DAYS: Record<RecapCampaign, string> = { reminder: "2026-12-26", ready: "2027-01-04" };

/**
 * Plafond d'e-mails du rappel par jour (décision du 15/12) : l'offre gratuite de Resend en permet 100,
 * les 30 autres restent aux e-mails habituels (inscription, mot de passe, relances).
 */
export const EMAIL_DAILY_CAP = 70;
/**
 * Plafond quand le volume ne tient plus en 70 par jour (nouveaux inscrits, armement tardif) : décision
 * du 15/12 au soir. Il en reste 20 aux e-mails habituels.
 */
export const EMAIL_DAILY_MAX = 80;

export interface SendWindow {
  /** Jours d'envoi, heure de Paris, bornes comprises. */
  firstDay: string;
  lastDay: string;
  /** Créneau, heure de Paris : de `fromHour` inclus à `untilHour` exclu. */
  fromHour: number;
  untilHour: number;
}

/**
 * Crons (décision du 15/12) : plusieurs créneaux dans la fenêtre, chacun reprenant où le précédent
 * s'est arrêté, puis un contrôle à 15h le dernier jour. Rappel : e-mails chaque jour à 10h du 15/12 au
 * 29/12 (départ calculé, voir `emailAllowanceToday`), push le 26/12 à 10h. « Prête » : push le 4/01 de
 * 12h à 14h. Les crons Vercel reviennent chaque année : les jours sont vérifiés ici.
 */
export const SEND_WINDOWS: Record<RecapCampaign, Partial<Record<RecapChannel, SendWindow>>> = {
  reminder: {
    push: { firstDay: "2026-12-26", lastDay: "2026-12-26", fromHour: 10, untilHour: 11 },
    email: { firstDay: "2026-12-15", lastDay: "2026-12-29", fromHour: 10, untilHour: 11 },
  },
  ready: { push: { firstDay: "2027-01-04", lastDay: "2027-01-04", fromHour: 12, untilHour: 14 } },
};

export interface CampaignState {
  /** Armement des envois automatiques (`YearRecapRun.approvedAt`). */
  approvedAt: Date | null;
  disabled: boolean;
  /** Statut du calcul des récaps. */
  status: string | null;
  /** Erreurs du dernier passage du calcul (`resultErrors`), null sans totaux. */
  errors: number | null;
  recapCount: number;
}

export type CampaignDecision = "SEND" | "OUTSIDE_WINDOW" | "NOT_ARMED" | "DISABLED" | Exclude<RecapReadiness, "READY">;

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function inWindow(window: SendWindow, now: Date): boolean {
  const { day, hour } = parisDayAndHour(now);
  return day >= window.firstDay && day <= window.lastDay && hour >= window.fromHour && hour < window.untilHour;
}

/** Canaux dont le créneau est ouvert, dans l'ordre d'envoi. */
export function openChannels(campaign: RecapCampaign, now: Date): RecapChannel[] {
  return CAMPAIGN_CHANNELS[campaign].filter((channel) => {
    const window = SEND_WINDOWS[campaign][channel];
    return !!window && inWindow(window, now);
  });
}

/**
 * Un créneau du cron peut-il envoyer ? Le 4/01, seulement si le calcul est allé au bout avec moins de
 * 1 % d'erreurs (`recapReadiness`).
 */
export function campaignDecision(campaign: RecapCampaign, state: CampaignState, now: Date): CampaignDecision {
  if (openChannels(campaign, now).length === 0) return "OUTSIDE_WINDOW";
  if (state.disabled) return "DISABLED";
  if (!state.approvedAt) return "NOT_ARMED";
  if (campaign === "ready") {
    const readiness = recapReadiness(state);
    if (readiness !== "READY") return readiness;
  }
  return "SEND";
}

/**
 * E-mails du rappel permis aujourd'hui. Départ le plus tard possible : le jour où les jours suivants, à
 * 70 par jour, ne suffiraient plus pour finir le 29/12. Une fois parti, l'envoi continue chaque jour
 * jusqu'à épuisement : 70, ou ce qu'il faut pour finir le 29/12, 80 au plus. Le plafond vaut pour la
 * journée, tous créneaux confondus.
 */
export function emailAllowanceToday(input: { now: Date; pending: number; started: boolean; sentToday: number }): number {
  const window = SEND_WINDOWS.reminder.email!;
  const { day } = parisDayAndHour(input.now);
  if (day < window.firstDay || day > window.lastDay) return 0;
  const daysAfter = daysBetween(day, window.lastDay);
  if (!input.started && input.pending <= EMAIL_DAILY_CAP * daysAfter) return 0;
  // Ce qui attendait au matin (déjà partis compris), réparti sur les jours qui restent.
  const needed = Math.ceil((input.pending + input.sentToday) / (daysAfter + 1));
  const target = Math.min(EMAIL_DAILY_MAX, Math.max(EMAIL_DAILY_CAP, needed));
  return Math.max(0, target - input.sentToday);
}

/**
 * Jour de départ prévu des e-mails pour `pending` comptes, et ce qui ne tiendrait pas avant la fin du
 * 29/12. Null s'il n'y a rien à envoyer.
 */
export function plannedEmailStart(pending: number, now: Date): { day: string; overflow: number } | null {
  if (pending === 0) return null;
  const window = SEND_WINDOWS.reminder.email!;
  const { day, hour } = parisDayAndHour(now);
  // Premier créneau encore possible : aujourd'hui avant la fin du créneau, sinon demain.
  let earliest = hour < window.untilHour ? day : addDays(day, 1);
  if (earliest < window.firstDay) earliest = window.firstDay;
  const latest = addDays(window.lastDay, 1 - Math.ceil(pending / EMAIL_DAILY_CAP));
  const start = latest > earliest ? latest : earliest;
  const capacity = start > window.lastDay ? 0 : EMAIL_DAILY_MAX * (daysBetween(start, window.lastDay) + 1);
  return { day: start, overflow: Math.max(0, pending - capacity) };
}

/** Contrôles de 15h : le dernier jour de chaque envoi, après son créneau. */
export function watchChecks(now: Date): { campaign: RecapCampaign; channel: RecapChannel }[] {
  const { day, hour } = parisDayAndHour(now);
  const checks: { campaign: RecapCampaign; channel: RecapChannel }[] = [];
  for (const campaign of ["reminder", "ready"] as const) {
    for (const channel of CAMPAIGN_CHANNELS[campaign]) {
      const window = SEND_WINDOWS[campaign][channel];
      if (window && day === window.lastDay && hour >= window.untilHour) checks.push({ campaign, channel });
    }
  }
  return checks;
}

/** Le push d'abord le 26/12 : il part en une minute, les e-mails suivent le débit de Resend. */
export const CAMPAIGN_CHANNELS: Record<RecapCampaign, RecapChannel[]> = { reminder: ["push", "email"], ready: ["push"] };
/** En journée, heure de Paris : de 9 h à 21 h. */
const SEND_HOURS = { from: 9, until: 21 };
/**
 * E-mails : les 3 premiers envois d'un passage tous refusés (même pour l'adresse) : arrêt, filet si un
 * refus général passait pour un refus d'adresse. Ces comptes restent marqués : les libérer bloquerait
 * chaque passage sur les mêmes adresses.
 */
export const FAILURE_STREAK_STOP = 3;
/** Une clé par compte et par canal, gardée 30 jours (spec §13). */
export const CLAIM_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Message d'un compte le 26/12, d'après ses maillots. */
export function reminderMessageFor(input: { jerseyCount: number; addedInSeason: number }): RecapReminderMessage {
  if (input.addedInSeason > 0) return "season";
  return input.jerseyCount > 0 ? "locker" : "empty";
}

/**
 * Relance « collection vide » partie ou à partir ce jour-là (cron quotidien de 10 h) : pas deux e-mails
 * le même jour. Partie le jour même = jour de la relance égal à l'âge du compte.
 */
export function emptyReminderToday(ageDays: number, reminderStep: number): boolean {
  return dueReminderStep(ageDays, reminderStep) !== null || (reminderStep > 0 && ageDays === reminderStep);
}

function parisDayAndHour(now: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
}

/** Envoi des e-mails du jour à la main (/admin/recap) : de 9h à 21h, heure de Paris. */
const MANUAL_HOURS = { from: 9, until: 21 };

/** Raison de refuser le bouton « Envoyer les e-mails du jour maintenant », ou null. */
export function manualSendRefusal(state: { approvedAt: Date | null; disabled: boolean }, now: Date): "DISABLED" | "NOT_ARMED" | "OUTSIDE_HOURS" | null {
  if (state.disabled) return "DISABLED";
  if (!state.approvedAt) return "NOT_ARMED";
  const { hour } = parisDayAndHour(now);
  return hour >= MANUAL_HOURS.from && hour < MANUAL_HOURS.until ? null : "OUTSIDE_HOURS";
}

/** Raison de refuser un push de secours maintenant, ou null. L'essai sur un compte n'y est pas soumis. */
export function sendWindowError(campaign: RecapCampaign, now: Date): string | null {
  const { day, hour } = parisDayAndHour(now);
  if (day !== CAMPAIGN_DAYS[campaign]) return `envoi prévu le ${CAMPAIGN_DAYS[campaign]} (heure de Paris), nous sommes le ${day}`;
  if (hour < SEND_HOURS.from || hour >= SEND_HOURS.until) {
    return `envoi en journée seulement, de ${SEND_HOURS.from} h à ${SEND_HOURS.until} h (heure de Paris)`;
  }
  return null;
}

export function reminderKey(campaign: RecapCampaign, channel: RecapChannel, userId: string): string {
  return `recap:${RECAP_YEAR}:${campaign}:${channel}:${userId}`;
}

/** Posée quand plus aucun compte n'attend : le contrôle de l'après-midi la cherche. */
export function campaignDoneKey(campaign: RecapCampaign, channel: RecapChannel): string {
  return `recap:${RECAP_YEAR}:${campaign}:${channel}:done`;
}

function pushKey(campaign: RecapCampaign, message: RecapReminderMessage): RecapPushKey {
  if (campaign === "reminder") return message === "season" ? "reminderSeason" : message === "locker" ? "reminderLocker" : "reminderEmpty";
  if (message === "empty") throw new Error("pas de push « prête » pour un compte vide");
  return message === "season" ? "readySeason" : "readyLocker";
}

const deviceLocale = (locale: string | null): Locale => (locale && isLocale(locale) ? locale : defaultLocale);

/** Code d'erreur sans donnée personnelle : seuls nos codes passent, le reste devient « erreur ». */
function errorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return /^(resend|apns):[\w :-]{1,60}$/.test(message) ? message : "erreur";
}

/**
 * Envoie (ou compte, en simulation) une campagne. En envoi réel, la clé anti-doublon est posée
 * AVANT l'envoi : un résultat incertain n'est jamais relancé, mieux vaut un message manquant
 * qu'un doublon. Redis en panne : arrêt (l'erreur remonte).
 */
export async function runRecapCampaign(input: {
  campaign: RecapCampaign;
  channel: RecapChannel;
  mode: CampaignMode;
  recipients: RecapRecipient[];
  deps: CampaignDeps;
  /** Relu avant chaque compte : limite de temps du créneau, interrupteur. */
  keepGoing?: () => Promise<boolean>;
  /** Comptes à servir au plus (plafond du jour). Les comptes déjà servis n'y comptent pas. */
  limit?: number;
  now?: Date;
}): Promise<CampaignTotals> {
  const { campaign, channel, mode, recipients, deps, keepGoing, limit } = input;
  // Jour de Resend (UTC) : un envoi refusé pour quota repart un autre jour avec une clé neuve.
  const sendDay = (input.now ?? new Date()).toISOString().slice(0, 10);
  if (!CAMPAIGN_CHANNELS[campaign].includes(channel)) throw new Error(`campagne ${campaign} : pas d'envoi par ${channel}`);

  const totals: CampaignTotals = {
    campaign,
    channel,
    mode,
    accounts: recipients.length,
    byMessage: {},
    byLocale: {},
    sent: 0,
    alreadySent: 0,
    failed: 0,
    remaining: 0,
    ...(channel === "push" ? { devices: { sent: 0, failed: 0, removed: 0 } } : {}),
    errors: {},
  };
  const bump = <K extends string>(record: Partial<Record<K, number>>, key: K) => {
    record[key] = (record[key] ?? 0) + 1;
  };

  type Outcome = "sent" | "failed";
  const sendEmail = async (recipient: RecapRecipient): Promise<Outcome> => {
    if (!recipient.email) {
      bump(totals.errors, "sans adresse");
      return "failed";
    }
    try {
      const mail = await buildRecapReminderEmail({ message: recipient.message, locale: recipient.locale, userId: recipient.userId });
      // Essai : pas de clé, sinon Resend refuserait un deuxième message sur le même compte le même jour.
      const idempotencyKey = mode === "test" ? undefined : `recap-${RECAP_YEAR}-${campaign}-email-${recipient.userId}-${sendDay}`;
      await deps.sendEmail(recipient.email, mail, idempotencyKey);
      return "sent";
    } catch (error) {
      if (error instanceof CampaignStop) throw error;
      if (error instanceof AddressRefusedError) {
        bump(totals.errors, errorCode(error));
        return "failed";
      }
      // Domaine, code inconnu, e-mail impossible à construire… : rien ne prouve que l'adresse soit en cause.
      const code = errorCode(error);
      throw new CampaignStop(code === "erreur" ? "erreur avant l'envoi" : code);
    }
  };

  const sendPush = async (recipient: RecapRecipient): Promise<boolean> => {
    const devices = totals.devices!;
    const key = pushKey(campaign, recipient.message);
    const stale: string[] = [];
    let delivered = 0;
    for (const device of recipient.devices) {
      // Sans `type` : toutes les versions de l'app s'ouvrent normalement (décision du 15/12).
      const result = await deps
        .sendPush(device.token, buildRecapPushMessage(key, device.locale), device.environment)
        .catch(() => ({ ok: false, invalid: false, status: 0, reason: "réseau" }));
      if (result.ok) {
        delivered++;
        devices.sent++;
        continue;
      }
      // Clé APNs refusée : aucun appareil ne recevra rien, inutile de continuer.
      if (result.status === 403 && delivered === 0) throw new CampaignStop(`apns:403${result.reason ? ` ${result.reason}` : ""}`.slice(0, 60));
      devices.failed++;
      if (result.invalid) stale.push(device.token);
      else bump(totals.errors, `apns:${result.status}${result.reason ? ` ${result.reason}` : ""}`.slice(0, 60));
    }
    if (stale.length > 0) {
      await deps.removeTokens(stale);
      devices.removed += stale.length;
    }
    return delivered > 0;
  };

  let served = 0;
  let attempted = 0;
  let failedAtStart = 0;
  for (const [index, recipient] of recipients.entries()) {
    const limitReached = limit !== undefined && served >= limit;
    if (mode !== "simulation" && (limitReached || (keepGoing && !(await keepGoing())))) {
      totals.remaining = recipients.length - index;
      break;
    }
    bump(totals.byMessage, recipient.message);
    if (channel === "email") bump(totals.byLocale, recipient.locale);
    else for (const device of recipient.devices) bump(totals.byLocale, deviceLocale(device.locale));
    if (mode === "simulation") continue;

    const key = reminderKey(campaign, channel, recipient.userId);
    if (mode === "apply" && !(await deps.claim(key))) {
      totals.alreadySent++;
      continue;
    }
    served++;
    try {
      const outcome: Outcome = channel === "email" ? await sendEmail(recipient) : (await sendPush(recipient)) ? "sent" : "failed";
      attempted++;
      if (outcome === "sent") totals.sent++;
      else {
        totals.failed++;
        if (attempted === failedAtStart + 1) failedAtStart++;
        // Push : un compte aux appareils périmés n'est pas une panne, d'où les e-mails seulement.
        if (channel === "email" && failedAtStart >= FAILURE_STREAK_STOP) {
          totals.stopped = `resend:${FAILURE_STREAK_STOP} premiers e-mails refusés`;
          totals.remaining = recipients.length - index - 1;
          break;
        }
      }
    } catch (error) {
      if (!(error instanceof CampaignStop)) throw error;
      // Rien n'est parti pour ce compte : il reste à servir.
      if (mode === "apply") await deps.release(key);
      totals.stopped = error.code;
      totals.remaining = recipients.length - index;
      break;
    }
    await deps.pause(channel);
  }
  return totals;
}
