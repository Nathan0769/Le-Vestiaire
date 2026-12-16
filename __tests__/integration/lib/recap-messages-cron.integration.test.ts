import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { campaignTotalsKey, cronRecapCampaign, cronRecapWatch, emailDaysKey, emailLockKey, releaseUnsentEmails, sendRecapEmailsNow, type CampaignStore } from "@/lib/recap/messages-cron";
import { AddressRefusedError, CampaignStop, type CampaignDeps } from "@/lib/recap/reminder";
import { reportError } from "@/lib/report-error";
import "@/__tests__/setup.integration";

vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/push/apns", () => ({ apnsConfigured: () => true, sendApns: vi.fn() }));

const DEC26 = new Date("2026-12-26T10:00:00+01:00");
const JAN4 = new Date("2027-01-04T12:00:00+01:00");
const ARMED = new Date("2026-12-15T18:00:00+01:00");
const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00+01:00`);

/** Redis et les envois en mémoire : mêmes clés pour l'envoi et la reprise. */
function memoryBackend() {
  const keys = new Map<string, unknown>();
  const totals = new Map<string, Record<string, number>>();
  const deps: CampaignDeps = {
    claim: vi.fn(async (key: string) => {
      if (keys.has(key)) return false;
      keys.set(key, 1);
      return true;
    }),
    release: vi.fn(async (key: string) => void keys.delete(key)),
    sendEmail: vi.fn(async () => undefined),
    sendPush: vi.fn(async () => ({ ok: true, invalid: false, status: 200 })),
    removeTokens: vi.fn(async () => undefined),
    pause: vi.fn(async () => undefined),
  };
  const store: CampaignStore = {
    claimedAmong: vi.fn(async (list: string[]) => new Set(list.filter((k) => keys.has(k)))),
    isDone: async (key) => keys.has(key),
    markDone: async (key, value) => void keys.set(key, value),
    addTotals: async (key, add) => {
      const current = totals.get(key) ?? {};
      for (const [field, n] of Object.entries(add)) current[field] = (current[field] ?? 0) + n;
      totals.set(key, current);
    },
    readTotals: async (key) => totals.get(key) ?? {},
    lock: async (key) => {
      if (keys.has(key)) return false;
      keys.set(key, 1);
      return true;
    },
    unlock: async (key) => void keys.delete(key),
    listKeys: async (prefix) => [...keys.keys()].filter((k) => k.startsWith(prefix)),
    deleteKeys: async (list) => list.forEach((k) => keys.delete(k)),
  };
  return { deps, store, keys };
}

let jerseyId: string;
beforeEach(async () => {
  vi.mocked(reportError).mockClear();
  // Ligne unique par année, hors du nettoyage commun
  await prismaTest.yearRecapRun.deleteMany();
  const club = await createTestClub((await createTestLeague()).id);
  jerseyId = (await createTestJersey(club.id)).id;
});

const arm = (data: Record<string, unknown> = {}) =>
  prismaTest.yearRecapRun.create({ data: { year: 2026, approvedAt: ARMED, ...data } });
const device = (userId: string, token: string) =>
  prismaTest.pushToken.create({ data: { userId, token, platform: "ios", environment: "production", locale: "fr" } });

async function members() {
  const withPhone = await createTestUser({ createdAt: new Date("2025-03-01") });
  const mailOnly = await createTestUser({ createdAt: new Date("2025-03-01") });
  await prismaTest.userJersey.create({ data: { userId: withPhone.id, jerseyId, condition: "GOOD", createdAt: new Date("2026-06-01") } });
  await device(withPhone.id, "t1");
  return { withPhone, mailOnly };
}

/** Comptes anciens, e-mails acceptés, sans relance ce jour-là. Adresses `<prefix>-<n>@example.com`. */
async function accounts(prefix: string, count: number, collection?: Date) {
  await prismaTest.user.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      email: `${prefix}-${i}@example.com`,
      username: `${prefix}-${i}`,
      name: "Membre",
      emailVerified: true,
      createdAt: new Date(Date.UTC(2025, 2, 1, 0, 0, i)),
    })),
  });
  if (!collection) return;
  const users = await prismaTest.user.findMany({ where: { email: { startsWith: `${prefix}-` } }, select: { id: true } });
  await prismaTest.userJersey.createMany({ data: users.map((u) => ({ userId: u.id, jerseyId, condition: "GOOD" as const, createdAt: collection })) });
}

const reported = () => vi.mocked(reportError).mock.calls.map(([context, error]) => `${context} | ${(error as Error).message}`);
const mailedTo = (deps: CampaignDeps) => vi.mocked(deps.sendEmail).mock.calls.map(([to]) => to);

describe("cronRecapCampaign, rappel", () => {
  it("26/12 : le push part une seule fois ; les e-mails attendent leur jour de départ", async () => {
    await arm();
    await members();
    const backend = memoryBackend();
    const first = await cronRecapCampaign("reminder", { now: DEC26, ...backend });
    expect(first.decision).toBe("SEND");
    expect(first.channels).toEqual([
      expect.objectContaining({ channel: "push", done: true, sent: 1 }),
      expect.objectContaining({ channel: "email", waiting: true, sent: 0 }),
    ]);
    await cronRecapCampaign("reminder", { now: at("2026-12-26", "10:20"), ...backend });
    expect(backend.deps.sendPush).toHaveBeenCalledTimes(1);
    // Deux e-mails : ils partent le 29/12, dernier jour, pas avant.
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();

    await cronRecapWatch({ now: at("2026-12-26", "15:00"), store: backend.store });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("e-mails : départ calculé, 70 par jour tous créneaux confondus, « Ta saison » puis « Ton vestiaire » puis comptes vides", async () => {
    await arm();
    await accounts("vide", 70);
    await accounts("vestiaire", 2, new Date("2025-06-01"));
    await accounts("saison", 3, new Date("2026-06-01"));
    const backend = memoryBackend();

    // 27/12 : 75 comptes tiennent dans les deux jours suivants, rien ne part.
    await cronRecapCampaign("reminder", { now: at("2026-12-27"), ...backend });
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();

    // 28/12 : il faut partir ; 70 e-mails, puis plus rien ce jour-là.
    const day1 = await cronRecapCampaign("reminder", { now: at("2026-12-28"), ...backend });
    expect(day1.channels).toEqual([expect.objectContaining({ channel: "email", sent: 70, remaining: 5, done: false })]);
    expect(mailedTo(backend.deps).slice(0, 5)).toEqual([
      "saison-0@example.com",
      "saison-1@example.com",
      "saison-2@example.com",
      "vestiaire-0@example.com",
      "vestiaire-1@example.com",
    ]);
    await cronRecapCampaign("reminder", { now: at("2026-12-28", "10:20"), ...backend });
    await cronRecapCampaign("reminder", { now: at("2026-12-28", "10:40"), ...backend });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(70);
    expect(await backend.store.readTotals("recap:2026:reminder:email:days")).toEqual({ "2026-12-28": 70 });

    // 29/12 : le reste, sans doublon.
    const day2 = await cronRecapCampaign("reminder", { now: at("2026-12-29"), ...backend });
    expect(day2.channels).toEqual([expect.objectContaining({ channel: "email", sent: 5, remaining: 0, done: true })]);
    expect(new Set(mailedTo(backend.deps)).size).toBe(75);
    expect(await backend.store.readTotals("recap:2026:reminder:email:totals")).toEqual({ sent: 75, failed: 0, removed: 0 });

    await cronRecapWatch({ now: at("2026-12-29", "15:00"), store: backend.store });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("plus de comptes que de place avant la fin du 29/12 (80 au plus ce jour-là) : le contrôle de 15h le signale", async () => {
    await arm();
    await accounts("vide", 82);
    const backend = memoryBackend();
    await cronRecapCampaign("reminder", { now: at("2026-12-29"), ...backend });
    await cronRecapCampaign("reminder", { now: at("2026-12-29", "10:20"), ...backend });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(80);
    expect(reportError).not.toHaveBeenCalled();

    await cronRecapWatch({ now: at("2026-12-29", "15:00"), store: backend.store });
    expect(reported()).toEqual(["recap-auto/watch | Rappel par e-mail : 2 comptes non servis le 29/12, dernier jour d'envoi"]);
    // Après le 29/12, plus aucun envoi.
    expect((await cronRecapCampaign("reminder", { now: at("2026-12-30"), ...backend })).decision).toBe("OUTSIDE_WINDOW");
  });

  it("quota Resend atteint : arrêt pour la journée sans marquer le compte, reprise le lendemain", async () => {
    await arm();
    await accounts("vide", 75);
    const backend = memoryBackend();
    let sends = 0;
    backend.deps.sendEmail = vi.fn(async () => {
      if (++sends === 3) throw new CampaignStop("resend:daily_quota_exceeded");
    });
    const day1 = await cronRecapCampaign("reminder", { now: at("2026-12-28"), ...backend });
    expect(day1.channels).toEqual([expect.objectContaining({ channel: "email", sent: 2, stopped: "resend:daily_quota_exceeded" })]);
    expect(reported()).toEqual(["recap-auto/reminder | Rappel par e-mail : quota Resend atteint (resend:daily_quota_exceeded), reprise demain"]);
    const refused = mailedTo(backend.deps)[2];

    // Les créneaux suivants du même jour ne retentent pas.
    await cronRecapCampaign("reminder", { now: at("2026-12-28", "10:20"), ...backend });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(3);

    // Le lendemain, dernier jour : le compte refusé est servi avec les 72 autres (sous les 80).
    await cronRecapCampaign("reminder", { now: at("2026-12-29"), ...backend });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(76);
    expect(mailedTo(backend.deps).slice(3)).toContain(refused);
  });

  it("limite de temps atteinte : le créneau suivant reprend, sans doublon", async () => {
    await arm();
    await members();
    const backend = memoryBackend();
    const cut = await cronRecapCampaign("reminder", { now: DEC26, ...backend, budgetMs: 0 });
    expect(cut.channels).toEqual([expect.objectContaining({ channel: "push", remaining: 1, done: false })]);
    expect(backend.deps.sendPush).not.toHaveBeenCalled();

    await cronRecapCampaign("reminder", { now: at("2026-12-26", "10:20"), ...backend });
    expect(backend.deps.sendPush).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("push du 26/12 jamais terminé : le contrôle de 15h le signale", async () => {
    await arm();
    await members();
    const backend = memoryBackend();
    await cronRecapCampaign("reminder", { now: DEC26, ...backend, budgetMs: 0 });
    await cronRecapWatch({ now: at("2026-12-26", "15:00"), store: backend.store });
    expect(reported()).toEqual(["recap-auto/watch | Rappel push du 26/12 non terminé"]);
  });

  it("non armé : rien ne part ; signalé dès qu'un envoi aurait dû partir", async () => {
    await members();
    const backend = memoryBackend();
    // 16/12 : deux e-mails, rien n'est encore dû.
    expect((await cronRecapCampaign("reminder", { now: at("2026-12-16"), ...backend })).decision).toBe("NOT_ARMED");
    expect(reportError).not.toHaveBeenCalled();

    expect((await cronRecapCampaign("reminder", { now: DEC26, ...backend })).decision).toBe("NOT_ARMED");
    expect(backend.deps.sendPush).not.toHaveBeenCalled();
    expect(reported()).toEqual(["recap-auto/reminder | Rappel du récap bloqué : NOT_ARMED"]);
  });

  it("non armé le jour du départ des e-mails : signalé", async () => {
    await accounts("vide", 75);
    const backend = memoryBackend();
    await cronRecapCampaign("reminder", { now: at("2026-12-28"), ...backend });
    expect(reported()).toEqual(["recap-auto/reminder | Rappel du récap bloqué : NOT_ARMED"]);
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();
  });

  it("interrupteur coupé, ou hors fenêtre : rien, sans signalement", async () => {
    await arm({ disabled: true });
    await members();
    const backend = memoryBackend();
    expect((await cronRecapCampaign("reminder", { now: DEC26, ...backend })).decision).toBe("DISABLED");
    expect((await cronRecapCampaign("reminder", { now: at("2027-12-26"), ...backend })).decision).toBe("OUTSIDE_WINDOW");
    await cronRecapWatch({ now: at("2026-12-26", "15:00"), store: backend.store });
    await cronRecapWatch({ now: at("2026-12-29", "15:00"), store: backend.store });
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("interrupteur coupé pendant l'envoi : arrêt au plus tard 20 comptes après", async () => {
    await arm();
    await accounts("membre", 30);
    const backend = memoryBackend();
    let sends = 0;
    backend.deps.sendEmail = vi.fn(async () => {
      if (++sends === 5) await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { disabled: true } });
    });
    const result = await cronRecapCampaign("reminder", { now: at("2026-12-29"), ...backend });
    expect(sends).toBeLessThanOrEqual(20);
    expect(result.channels.find((c) => c.channel === "email")).toMatchObject({ done: false });
  });

  it("adresses refusées : signalées avec leur code seulement, jamais relancées", async () => {
    await arm();
    await members();
    const backend = memoryBackend();
    backend.deps.sendEmail = vi.fn(async () => {
      throw new AddressRefusedError("resend:validation_error 422");
    });
    await cronRecapCampaign("reminder", { now: at("2026-12-29"), ...backend });
    await cronRecapCampaign("reminder", { now: at("2026-12-29", "10:20"), ...backend });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(2);
    expect(reported()).toEqual(["recap-auto/reminder | Rappel par e-mail : 2 échecs (resend:validation_error 422 2)"]);
  });

  it("Redis en panne : l'erreur remonte avant tout envoi", async () => {
    await arm();
    await members();
    const backend = memoryBackend();
    backend.store.claimedAmong = vi.fn(async () => {
      throw new Error("redis down");
    });
    await expect(cronRecapCampaign("reminder", { now: DEC26, ...backend })).rejects.toThrow("redis down");
    expect(backend.deps.sendPush).not.toHaveBeenCalled();
  });
});

describe("cronRecapCampaign, 4/01", () => {
  /** Un récap pour le membre équipé d'un iPhone, plus `extra` récaps sans appareil. */
  async function withRecaps(extra = 0) {
    const { withPhone, mailOnly } = await members();
    const other = await createTestUser();
    await device(other.id, "t2");
    await prismaTest.yearRecap.create({ data: { userId: withPhone.id, year: 2026, kind: "SEASON", dataVersion: 1, data: {}, jerseyCount: 1 } });
    if (extra > 0) {
      await accounts("recap", extra);
      const users = await prismaTest.user.findMany({ where: { email: { startsWith: "recap-" } }, select: { id: true } });
      await prismaTest.yearRecap.createMany({
        data: users.map((u) => ({ userId: u.id, year: 2026, kind: "SEASON" as const, dataVersion: 1, data: {}, jerseyCount: 1 })),
      });
    }
    return { withPhone, mailOnly, other };
  }

  it("calcul terminé : push aux membres dont le récap est prêt, une seule fois", async () => {
    await arm({ status: "DONE", startedAt: new Date("2027-01-01T00:05:00+01:00"), result: { errors: 0 } });
    await withRecaps();
    const backend = memoryBackend();
    await cronRecapCampaign("ready", { now: JAN4, ...backend });
    await cronRecapCampaign("ready", { now: new Date("2027-01-04T12:10:00+01:00"), ...backend });
    expect(backend.deps.sendPush).toHaveBeenCalledTimes(1);
    expect(vi.mocked(backend.deps.sendPush).mock.calls[0][0]).toBe("t1");
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();
    await cronRecapWatch({ now: new Date("2027-01-04T15:00:00+01:00"), store: backend.store });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("calcul terminé avec des erreurs sous 1 % des récaps écrits : le push part", async () => {
    // 101 récaps écrits, 1 erreur.
    await arm({ status: "FAILED", result: { errors: 1, written: 101 } });
    await withRecaps(100);
    const backend = memoryBackend();
    expect((await cronRecapCampaign("ready", { now: JAN4, ...backend })).decision).toBe("SEND");
    expect(backend.deps.sendPush).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["1 % d'erreurs ou plus", { status: "FAILED", result: { errors: 2, written: 101 } }, "TOO_MANY_ERRORS"],
    ["calcul planté avant la fin", { status: "FAILED", result: { status: "FAILED" } }, "RECAP_NOT_DONE"],
    ["calcul jamais lancé", {}, "RECAP_NOT_DONE"],
  ])("%s : rien ne part, et c'est signalé", async (_, run, decision) => {
    await arm(run);
    await withRecaps(100);
    const backend = memoryBackend();
    expect((await cronRecapCampaign("ready", { now: JAN4, ...backend })).decision).toBe(decision);
    expect(backend.deps.sendPush).not.toHaveBeenCalled();
    expect(reported()).toEqual([`recap-auto/ready | Push du 4/01 bloqué : ${decision}`]);
  });
});

describe("sendRecapEmailsNow : bouton « Envoyer les e-mails du jour maintenant »", () => {
  const DAY = "2026-12-29";

  it("cas du 16/12 : le cron s'arrête sur un refus général sans marquer ; le bouton envoie le reste du plafond, sans doublon", async () => {
    await arm();
    await accounts("vide", 90);
    const backend = memoryBackend();
    let calls = 0;
    backend.deps.sendEmail = vi.fn(async () => {
      if (++calls === 31) throw new CampaignStop("resend:sans-name 422");
    });
    const cron = await cronRecapCampaign("reminder", { now: at(DAY, "10:40"), ...backend });
    expect(cron.channels).toEqual([expect.objectContaining({ channel: "email", sent: 30, stopped: "resend:sans-name 422" })]);
    expect(reported()).toEqual(["recap-auto/reminder | Rappel par e-mail arrêté : resend:sans-name 422"]);
    // Le compte refusé n'est pas marqué : 30 clés seulement, compteur du jour à 30.
    expect([...backend.keys.keys()].filter((k) => k.startsWith("recap:2026:reminder:email:") && !k.endsWith(":lock"))).toHaveLength(30);
    expect((await backend.store.readTotals(emailDaysKey))["2026-12-29"]).toBe(30);

    const now = await sendRecapEmailsNow({ now: at(DAY, "15:00"), ...backend });
    expect(now).toEqual({ result: expect.objectContaining({ channel: "email", sent: 50 }) });
    const mailed = mailedTo(backend.deps);
    expect(mailed).toHaveLength(81);
    // Le 31e appel (refusé) repart, aucune adresse servie deux fois.
    expect(new Set(mailed.filter((_, i) => i !== 30)).size).toBe(80);
    expect((await backend.store.readTotals(emailDaysKey))["2026-12-29"]).toBe(80);

    // Plafond du jour atteint : un second clic n'envoie rien.
    expect(await sendRecapEmailsNow({ now: at(DAY, "16:00"), ...backend })).toEqual({ result: expect.objectContaining({ sent: 0, waiting: true }) });
    expect(backend.deps.sendEmail).toHaveBeenCalledTimes(81);
  });

  it("refusé si non armé, coupé, ou hors de 9h-21h (heure de Paris)", async () => {
    await accounts("vide", 90);
    const backend = memoryBackend();
    expect(await sendRecapEmailsNow({ now: at(DAY, "15:00"), ...backend })).toEqual({ refused: "NOT_ARMED" });
    await arm({ disabled: true });
    expect(await sendRecapEmailsNow({ now: at(DAY, "15:00"), ...backend })).toEqual({ refused: "DISABLED" });
    await prismaTest.yearRecapRun.update({ where: { year: 2026 }, data: { disabled: false } });
    expect(await sendRecapEmailsNow({ now: at(DAY, "08:59"), ...backend })).toEqual({ refused: "OUTSIDE_HOURS" });
    expect(await sendRecapEmailsNow({ now: at(DAY, "21:00"), ...backend })).toEqual({ refused: "OUTSIDE_HOURS" });
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();
    expect(await sendRecapEmailsNow({ now: at(DAY, "20:59"), ...backend })).toEqual({ result: expect.objectContaining({ sent: 80 }) });
  });

  it("une seule exécution à la fois : bouton refusé pendant un passage, et le cron attend le bouton", async () => {
    await arm();
    await accounts("vide", 90);
    const backend = memoryBackend();
    await backend.store.lock(emailLockKey, 300);
    expect(await sendRecapEmailsNow({ now: at(DAY, "15:00"), ...backend })).toEqual({ refused: "BUSY" });
    const cron = await cronRecapCampaign("reminder", { now: at(DAY, "10:20"), ...backend });
    expect(cron.channels).toEqual([expect.objectContaining({ channel: "email", sent: 0, busy: true })]);
    expect(backend.deps.sendEmail).not.toHaveBeenCalled();

    await backend.store.unlock(emailLockKey);
    await sendRecapEmailsNow({ now: at(DAY, "15:00"), ...backend });
    // Verrou rendu après le passage.
    expect(backend.keys.has(emailLockKey)).toBe(false);
  });
});

describe("releaseUnsentEmails : bilan et remise à servir après l'incident du 16/12", () => {
  const DAY = "2026-12-29";
  /** Passage du cron où Resend refuse tout sans que l'envoi s'arrête (code d'avant le correctif). */
  async function brokenPass(backend: ReturnType<typeof memoryBackend>, n: number) {
    for (let i = 0; i < n; i++) {
      const key = `recap:2026:reminder:email:compte-${i}`;
      await backend.deps.claim(key);
    }
    await backend.store.addTotals(emailDaysKey, { [DAY]: n });
    await backend.store.addTotals(campaignTotalsKey("reminder", "email"), { sent: 0, failed: n });
  }

  it("bilan et simulation : rien n'est écrit", async () => {
    await arm();
    const backend = memoryBackend();
    await brokenPass(backend, 70);
    const report = await releaseUnsentEmails({ apply: false, now: at(DAY, "15:00"), store: backend.store });
    expect(report).toEqual({ day: DAY, sent: 0, failed: 70, dayCount: 70, claimed: 70, allowed: true, released: 0 });
    expect(await backend.store.listKeys("recap:2026:reminder:email:compte-")).toHaveLength(70);
  });

  it("remise à servir : clés retirées, compteur du jour à zéro ; le bouton envoie ensuite le plafond du jour", async () => {
    await arm();
    await accounts("vide", 90);
    const backend = memoryBackend();
    await brokenPass(backend, 70);
    const report = await releaseUnsentEmails({ apply: true, now: at(DAY, "15:00"), store: backend.store });
    expect(report).toMatchObject({ claimed: 70, released: 70 });
    expect((await backend.store.readTotals(emailDaysKey))[DAY]).toBe(0);
    expect((await backend.store.readTotals(campaignTotalsKey("reminder", "email"))).failed).toBe(0);
    expect(await sendRecapEmailsNow({ now: at(DAY, "15:05"), ...backend })).toEqual({ result: expect.objectContaining({ sent: 80 }) });
  });

  it("refusée si Resend a accepté un seul e-mail du rappel, ou pendant un passage", async () => {
    await arm();
    const backend = memoryBackend();
    await brokenPass(backend, 5);
    await backend.store.addTotals(campaignTotalsKey("reminder", "email"), { sent: 1 });
    expect(await releaseUnsentEmails({ apply: true, now: at(DAY, "15:00"), store: backend.store })).toMatchObject({ allowed: false, released: 0 });
    expect(await backend.store.listKeys("recap:2026:reminder:email:compte-")).toHaveLength(5);

    const busy = memoryBackend();
    await brokenPass(busy, 5);
    await busy.store.lock(emailLockKey, 300);
    expect(await releaseUnsentEmails({ apply: true, now: at(DAY, "15:00"), store: busy.store })).toEqual({ refused: "BUSY" });
  });
});
