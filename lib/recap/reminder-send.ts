import type { Prisma } from "@prisma/client";
import type { Locale } from "@/i18n/locales";
import { accountLocale } from "@/lib/account-locale";
import prisma from "@/lib/prisma";
import { ageInDays } from "@/lib/reminders";
import {
  CampaignStop,
  CLAIM_TTL_SECONDS,
  TransientSendError,
  emptyReminderToday,
  reminderMessageFor,
  runRecapCampaign,
  type CampaignDeps,
  type RecapCampaign,
  type RecapChannel,
  type RecapRecipient,
  type RecapReminderMessage,
} from "./reminder";
import { RECAP_YEAR, SEASON_END, SEASON_START } from "./window";

/** Lectures en base et envois réels des messages du récap. Les règles sont dans reminder.ts. */

const IOS_DEVICES = { where: { platform: "ios" }, select: { token: true, environment: true, locale: true } } as const;

const USER_SELECT = {
  id: true,
  email: true,
  locale: true,
  createdAt: true,
  reminderStep: true,
  _count: { select: { collection: true } },
  pushTokens: IOS_DEVICES,
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;

/** Nombre de maillots ajoutés en 2026, par compte. */
async function seasonAdditions(userIds?: string[]): Promise<Map<string, number>> {
  const rows = await prisma.userJersey.groupBy({
    by: ["userId"],
    where: { createdAt: { gte: SEASON_START, lt: SEASON_END }, ...(userIds ? { userId: { in: userIds } } : {}) },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.userId, r._count._all]));
}

function toRecipient(user: UserRow, message: RecapReminderMessage, locale?: Locale): RecapRecipient {
  return {
    userId: user.id,
    message,
    locale: locale ?? accountLocale(user.locale),
    email: user.email,
    devices: user.pushTokens.map((d) => ({ ...d, locale: locale ?? d.locale })),
  };
}

/** Ordre d'envoi (décision du 15/12) : « Ta saison », puis « Ton vestiaire », puis les comptes vides. */
const MESSAGE_ORDER: Record<RecapReminderMessage, number> = { season: 0, locker: 1, empty: 2 };

/**
 * Destinataires d'une campagne, dans l'ordre d'envoi (par message, puis du plus ancien compte au plus
 * récent). E-mail : non banni, e-mails acceptés, sans relance « collection vide » ce jour-là. Push : non
 * banni, notifications acceptées, au moins un appareil iOS. Le 4/01 : seulement les comptes dont le
 * récap est écrit.
 */
export async function findRecapRecipients(campaign: RecapCampaign, channel: RecapChannel, now: Date): Promise<RecapRecipient[]> {
  const where: Prisma.UserWhereInput =
    channel === "email"
      ? { banned: false, emailMarketing: true }
      : { banned: false, notificationsEnabled: true, pushTokens: { some: { platform: "ios" } } };

  if (campaign === "ready") {
    const recaps = await prisma.yearRecap.findMany({
      where: { year: RECAP_YEAR, user: where },
      select: { kind: true, user: { select: USER_SELECT } },
    });
    return recaps.map((r) => toRecipient(r.user, r.kind === "LOCKER" ? "locker" : "season"));
  }

  const users = await prisma.user.findMany({ where, select: USER_SELECT, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const added = await seasonAdditions();
  const recipients = users.flatMap((user) => {
    const message = reminderMessageFor({ jerseyCount: user._count.collection, addedInSeason: added.get(user.id) ?? 0 });
    if (channel === "email" && message === "empty" && emptyReminderToday(ageInDays(user.createdAt, now), user.reminderStep)) return [];
    return [toRecipient(user, message)];
  });
  // Tri stable : l'ancienneté reste l'ordre à message égal.
  return recipients.sort((a, b) => MESSAGE_ORDER[a.message] - MESSAGE_ORDER[b.message]);
}

/**
 * Compte d'un essai : `superadmin`, une adresse ou un id (`userId`, prioritaire). Les accords (e-mails,
 * notifications) ne sont pas vérifiés : c'est un essai demandé par ce compte. Message et langue peuvent
 * être forcés.
 */
export async function findTestRecipient(input: {
  who: string;
  userId?: string;
  campaign: RecapCampaign;
  channel: RecapChannel;
  now: Date;
  message?: RecapReminderMessage;
  locale?: Locale;
}): Promise<RecapRecipient | null> {
  const user = await prisma.user.findFirst({
    where: input.userId ? { id: input.userId } : input.who === "superadmin" ? { role: "superadmin" } : { email: input.who },
    select: { ...USER_SELECT, yearRecaps: { where: { year: RECAP_YEAR }, select: { kind: true } } },
  });
  if (!user) return null;
  let message = input.message;
  if (!message && input.campaign === "ready") message = user.yearRecaps[0]?.kind === "LOCKER" ? "locker" : "season";
  if (!message) {
    const added = await seasonAdditions([user.id]);
    message = reminderMessageFor({ jerseyCount: user._count.collection, addedInSeason: added.get(user.id) ?? 0 });
  }
  return toRecipient(user, message, input.locale);
}

const TEST_SENDS: { label: string; campaign: RecapCampaign; channel: RecapChannel; message?: RecapReminderMessage }[] = [
  { label: "E-mail « Ta saison »", campaign: "reminder", channel: "email", message: "season" },
  { label: "E-mail « Ton vestiaire »", campaign: "reminder", channel: "email", message: "locker" },
  { label: "E-mail compte vide", campaign: "reminder", channel: "email", message: "empty" },
  // Push : le message de ce compte, comme le jour J.
  { label: "Push du 26/12", campaign: "reminder", channel: "push" },
  { label: "Push du 4/01", campaign: "ready", channel: "push" },
];

/**
 * Essai depuis /admin/recap, sur le seul compte `userId`, avec la clé d'API de la prod. Mode `test` :
 * aucune clé anti-doublon posée (personne n'est marqué), hors du compteur du jour, sans clé
 * d'idempotence Resend.
 */
export async function sendRecapTestMessages(input: {
  userId: string;
  now: Date;
  deps?: CampaignDeps;
}): Promise<{ label: string; sent: boolean; detail: string }[]> {
  const deps = input.deps ?? campaignDeps();
  const results: { label: string; sent: boolean; detail: string }[] = [];
  for (const send of TEST_SENDS) {
    const recipient = await findTestRecipient({ who: "", userId: input.userId, ...send, now: input.now });
    if (!recipient) throw new Error("compte de l'essai introuvable");
    if (send.channel === "push" && recipient.devices.length === 0) {
      results.push({ label: send.label, sent: false, detail: "aucun appareil iOS" });
      continue;
    }
    const totals = await runRecapCampaign({ ...send, mode: "test", recipients: [recipient], deps, now: input.now });
    const codes = Object.entries(totals.errors).map(([code, n]) => (n > 1 ? `${code} ×${n}` : code));
    if (totals.stopped) codes.unshift(totals.stopped);
    const sent = totals.sent > 0;
    const devices = totals.devices ? `${totals.devices.sent} appareil${totals.devices.sent > 1 ? "s" : ""}` : "envoyé";
    results.push({ label: send.label, sent, detail: [sent ? devices : "échec", ...codes].join(", ") });
  }
  return results;
}

/** Rien n'est parti, et les envois suivants échoueraient aussi : arrêt de la campagne. */
const RESEND_STOP_CODES = new Set([
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "invalid_from_address",
  "invalid_access",
  "security_error",
]);
/** Resend limite le débit par seconde : une requête refusée n'est pas partie, on la retente. */
const RATE_LIMIT_RETRIES = 3;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Envois réels : Redis (clé anti-doublon), Resend sans suivi, APNs. */
export function campaignDeps(): CampaignDeps {
  const redis = async () => (await import("@/lib/redis")).redis;
  return {
    async claim(key) {
      return (await (await redis()).set(key, 1, { nx: true, ex: CLAIM_TTL_SECONDS })) === "OK";
    },
    async release(key) {
      await (await redis()).del(key);
    },
    async sendEmail(to, mail, idempotencyKey) {
      const { resend, FROM_EMAIL } = await import("@/lib/email");
      for (let attempt = 0; ; attempt++) {
        const { error } = await resend.emails.send(
          {
            from: FROM_EMAIL,
            to,
            subject: mail.subject,
            html: mail.html,
            headers: { "List-Unsubscribe": `<${mail.unsubscribeUrl}>` },
          },
          idempotencyKey ? { idempotencyKey } : undefined
        );
        if (!error) return;
        const code = error.name ?? "erreur";
        if (code === "rate_limit_exceeded") {
          if (attempt < RATE_LIMIT_RETRIES) {
            await sleep(1000 * (attempt + 1));
            continue;
          }
          throw new CampaignStop("resend:rate_limit_exceeded");
        }
        if (RESEND_STOP_CODES.has(code)) throw new CampaignStop(`resend:${code}`);
        // Clé ou compte refusés : Resend peut renvoyer `validation_error` avec un 401 (constaté le 15/12).
        if (error.statusCode === 401 || error.statusCode === 403) throw new CampaignStop(`resend:${code} ${error.statusCode}`);
        // 5xx ou réseau (sans statut) : l'adresse n'y est pour rien.
        if (error.statusCode === null || error.statusCode === undefined || error.statusCode >= 500) throw new TransientSendError(`resend:${code}`);
        throw new Error(`resend:${code}`);
      }
    },
    async sendPush(token, message, environment) {
      const { sendApns } = await import("@/lib/push/apns");
      return sendApns(token, message, environment);
    },
    async removeTokens(tokens) {
      await prisma.pushToken.deleteMany({ where: { token: { in: tokens } } });
    },
    // E-mail : sous les 2 requêtes par seconde de Resend. Push : APNs n'impose rien à ce volume.
    pause: (channel) => sleep(channel === "email" ? 500 : 50),
  };
}
