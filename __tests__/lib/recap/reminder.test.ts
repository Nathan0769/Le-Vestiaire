import { describe, expect, it, vi } from "vitest";
import {
  CampaignStop,
  campaignDecision,
  emptyReminderToday,
  reminderKey,
  reminderMessageFor,
  EMAIL_DAILY_CAP,
  EMAIL_DAILY_MAX,
  AddressRefusedError,
  FAILURE_STREAK_STOP,
  emailAllowanceToday,
  openChannels,
  plannedEmailStart,
  runRecapCampaign,
  sendWindowError,
  watchChecks,
  type CampaignDeps,
  type RecapRecipient,
} from "@/lib/recap/reminder";

describe("reminderMessageFor", () => {
  it("un ajout en 2026 : ses cadeaux comptent", () => {
    expect(reminderMessageFor({ jerseyCount: 3, addedInSeason: 1 })).toBe("season");
  });

  it("une collection sans ajout en 2026 : « Ton vestiaire » sinon", () => {
    expect(reminderMessageFor({ jerseyCount: 3, addedInSeason: 0 })).toBe("locker");
  });

  it("aucun maillot : compte vide", () => {
    expect(reminderMessageFor({ jerseyCount: 0, addedInSeason: 0 })).toBe("empty");
  });
});

describe("emptyReminderToday", () => {
  it("relance due ce jour-là, pas encore partie", () => {
    expect(emptyReminderToday(7, 1)).toBe(true);
  });

  it("relance partie le jour même (le cron a tourné avant)", () => {
    expect(emptyReminderToday(7, 7)).toBe(true);
  });

  it("relance partie un autre jour, ou aucune due", () => {
    expect(emptyReminderToday(8, 7)).toBe(false);
    expect(emptyReminderToday(4, 1)).toBe(false);
    expect(emptyReminderToday(60, 30)).toBe(false);
  });
});

describe("sendWindowError", () => {
  it("26/12 en journée, heure de Paris", () => {
    expect(sendWindowError("reminder", new Date("2026-12-26T10:00:00+01:00"))).toBeNull();
  });

  it("refuse la veille, le lendemain et la nuit", () => {
    expect(sendWindowError("reminder", new Date("2026-12-25T23:30:00+01:00"))).not.toBeNull();
    expect(sendWindowError("reminder", new Date("2026-12-27T10:00:00+01:00"))).not.toBeNull();
    expect(sendWindowError("reminder", new Date("2026-12-26T07:30:00+01:00"))).not.toBeNull();
    expect(sendWindowError("reminder", new Date("2026-12-26T21:30:00+01:00"))).not.toBeNull();
  });

  it("le push « prête » part le 4/01 seulement", () => {
    expect(sendWindowError("ready", new Date("2027-01-04T11:00:00+01:00"))).toBeNull();
    expect(sendWindowError("ready", new Date("2026-12-26T11:00:00+01:00"))).not.toBeNull();
  });
});

describe("campaignDecision : crons du rappel et du 4/01", () => {
  const armed = { approvedAt: new Date("2026-12-15T18:00:00+01:00"), disabled: false, status: "DONE", errors: 0, recapCount: 300 };

  it("rappel : chaque jour du 15/12 au 29/12, de 10h à 11h (Paris)", () => {
    expect(campaignDecision("reminder", armed, new Date("2026-12-16T10:00:00+01:00"))).toBe("SEND");
    expect(campaignDecision("reminder", armed, new Date("2026-12-26T10:40:00+01:00"))).toBe("SEND");
    expect(campaignDecision("reminder", armed, new Date("2026-12-29T10:20:00+01:00"))).toBe("SEND");
    // Le rappel ne dépend pas du calcul, qui n'a pas encore eu lieu.
    expect(campaignDecision("reminder", { ...armed, status: null, recapCount: 0 }, new Date("2026-12-26T10:00:00+01:00"))).toBe("SEND");
  });

  it.each([
    ["16/12 à 9h59", new Date("2026-12-16T09:59:00+01:00")],
    ["16/12 à 11h", new Date("2026-12-16T11:00:00+01:00")],
    ["14/12", new Date("2026-12-14T10:00:00+01:00")],
    ["30/12", new Date("2026-12-30T10:00:00+01:00")],
    ["26/12 de l'année suivante", new Date("2027-12-26T10:00:00+01:00")],
  ])("rappel hors fenêtre : %s", (_, now) => {
    expect(campaignDecision("reminder", armed, now)).toBe("OUTSIDE_WINDOW");
  });

  it("4/01 de 12h à 14h (Paris) : push « prête », si le calcul est terminé et que des récaps existent", () => {
    expect(campaignDecision("ready", armed, new Date("2027-01-04T12:00:00+01:00"))).toBe("SEND");
    expect(campaignDecision("ready", armed, new Date("2027-01-04T14:00:00+01:00"))).toBe("OUTSIDE_WINDOW");
    expect(campaignDecision("ready", armed, new Date("2027-01-04T11:59:00+01:00"))).toBe("OUTSIDE_WINDOW");
  });

  it("4/01 : quelques erreurs, sous 1 % des récaps écrits, n'empêchent pas le push", () => {
    expect(campaignDecision("ready", { ...armed, status: "FAILED", errors: 2 }, new Date("2027-01-04T12:00:00+01:00"))).toBe("SEND");
  });

  it.each([
    ["non armé", { ...armed, approvedAt: null }, "NOT_ARMED"],
    ["interrupteur coupé", { ...armed, disabled: true }, "DISABLED"],
    ["calcul planté avant la fin", { ...armed, status: "FAILED", errors: null }, "RECAP_NOT_DONE"],
    ["calcul jamais lancé", { ...armed, status: null, errors: null }, "RECAP_NOT_DONE"],
    ["1 % d'erreurs ou plus", { ...armed, status: "FAILED", errors: 3 }, "TOO_MANY_ERRORS"],
    ["aucun récap", { ...armed, recapCount: 0 }, "NO_RECAPS"],
  ] as const)("4/01, refus : %s", (_, state, reason) => {
    expect(campaignDecision("ready", state, new Date("2027-01-04T12:00:00+01:00"))).toBe(reason);
  });

  it("rappel, refus : non armé ou coupé", () => {
    const at = new Date("2026-12-26T10:00:00+01:00");
    expect(campaignDecision("reminder", { ...armed, approvedAt: null }, at)).toBe("NOT_ARMED");
    expect(campaignDecision("reminder", { ...armed, disabled: true }, at)).toBe("DISABLED");
  });
});

describe("openChannels : canaux du créneau", () => {
  it("le push du rappel part le 26/12 seulement, les e-mails chaque jour", () => {
    expect(openChannels("reminder", new Date("2026-12-26T10:00:00+01:00"))).toEqual(["push", "email"]);
    expect(openChannels("reminder", new Date("2026-12-16T10:00:00+01:00"))).toEqual(["email"]);
    expect(openChannels("reminder", new Date("2026-12-26T12:00:00+01:00"))).toEqual([]);
    expect(openChannels("ready", new Date("2027-01-04T12:10:00+01:00"))).toEqual(["push"]);
  });
});

describe("emailAllowanceToday : 70 e-mails par jour, départ calculé pour finir le 29/12", () => {
  const at = (day: string) => new Date(`${day}T10:00:00+01:00`);

  it("départ quand les jours suivants ne suffiraient plus", () => {
    // 16/12 : 13 jours restent ensuite, soit 910 e-mails.
    expect(emailAllowanceToday({ now: at("2026-12-16"), pending: 980, started: false, sentToday: 0 })).toBe(70);
    expect(emailAllowanceToday({ now: at("2026-12-16"), pending: 910, started: false, sentToday: 0 })).toBe(0);
    expect(emailAllowanceToday({ now: at("2026-12-17"), pending: 910, started: false, sentToday: 0 })).toBe(70);
  });

  it("une fois parti, l'envoi continue chaque jour jusqu'à épuisement", () => {
    expect(emailAllowanceToday({ now: at("2026-12-20"), pending: 12, started: true, sentToday: 0 })).toBe(70);
  });

  it("le plafond vaut pour la journée, tous créneaux confondus", () => {
    expect(emailAllowanceToday({ now: at("2026-12-20"), pending: 500, started: true, sentToday: 50 })).toBe(20);
    expect(emailAllowanceToday({ now: at("2026-12-20"), pending: 500, started: true, sentToday: 70 })).toBe(0);
  });

  it("dernier jour : tout ce qui peut partir, 80 au plus ; hors des jours d'envoi : rien", () => {
    expect(emailAllowanceToday({ now: at("2026-12-29"), pending: 500, started: false, sentToday: 0 })).toBe(80);
    expect(emailAllowanceToday({ now: at("2026-12-30"), pending: 500, started: true, sentToday: 0 })).toBe(0);
    expect(emailAllowanceToday({ now: at("2026-12-14"), pending: 5000, started: false, sentToday: 0 })).toBe(0);
  });

  it("le plafond est une constante : 70", () => {
    expect(EMAIL_DAILY_CAP).toBe(70);
  });

  it("volume qui ne tient plus en 70 par jour : ce qu'il faut pour finir le 29/12, 80 au plus", () => {
    expect(EMAIL_DAILY_MAX).toBe(80);
    // 16/12 : 14 jours d'envoi. 1 050 / 14 = 75.
    expect(emailAllowanceToday({ now: at("2026-12-16"), pending: 1050, started: false, sentToday: 0 })).toBe(75);
    // Armé le 17/12 : 980 / 13 = 75,4.
    expect(emailAllowanceToday({ now: at("2026-12-17"), pending: 980, started: false, sentToday: 0 })).toBe(76);
    // Armé le 18/12 : 980 / 12 = 81,7, plafonné à 80.
    expect(emailAllowanceToday({ now: at("2026-12-18"), pending: 980, started: false, sentToday: 0 })).toBe(80);
  });

  it("nouveaux inscrits en cours de route : le rythme monte, sans dépasser 80 sur la journée", () => {
    // 20/12 : 10 jours restent, 720 en attente.
    expect(emailAllowanceToday({ now: at("2026-12-20"), pending: 720, started: true, sentToday: 0 })).toBe(72);
    // Second créneau : 72 déjà partis, la cible du jour ne bouge pas.
    expect(emailAllowanceToday({ now: at("2026-12-20"), pending: 648, started: true, sentToday: 72 })).toBe(0);
    expect(emailAllowanceToday({ now: at("2026-12-29"), pending: 200, started: true, sentToday: 60 })).toBe(20);
  });
});

describe("plannedEmailStart : jour de départ prévu, pour /admin/recap", () => {
  const afternoon = new Date("2026-12-15T14:00:00+01:00");

  it("980 e-mails le 15/12 après le créneau : départ le 16/12, tout tient", () => {
    expect(plannedEmailStart(980, afternoon)).toEqual({ day: "2026-12-16", overflow: 0 });
  });

  it("plus que 70 par jour : départ au plus tôt, jusqu'à 80 par jour, le surplus au-delà est annoncé", () => {
    expect(plannedEmailStart(1000, afternoon)).toEqual({ day: "2026-12-16", overflow: 0 });
    expect(plannedEmailStart(1200, afternoon)).toEqual({ day: "2026-12-16", overflow: 80 });
  });

  it("armé après le créneau du 16/12 : départ le 17/12, 980 tiennent encore", () => {
    expect(plannedEmailStart(980, new Date("2026-12-16T14:00:00+01:00"))).toEqual({ day: "2026-12-17", overflow: 0 });
    expect(plannedEmailStart(980, new Date("2026-12-17T14:00:00+01:00"))).toEqual({ day: "2026-12-18", overflow: 20 });
  });

  it("peu d'e-mails : départ tardif", () => {
    expect(plannedEmailStart(140, afternoon)).toEqual({ day: "2026-12-28", overflow: 0 });
    expect(plannedEmailStart(0, afternoon)).toBeNull();
  });
});

describe("watchChecks : contrôle de 15h, le dernier jour de chaque envoi", () => {
  it("push du 26/12, e-mails le 29/12, push du 4/01", () => {
    expect(watchChecks(new Date("2026-12-26T15:00:00+01:00"))).toEqual([{ campaign: "reminder", channel: "push" }]);
    expect(watchChecks(new Date("2026-12-29T15:00:00+01:00"))).toEqual([{ campaign: "reminder", channel: "email" }]);
    expect(watchChecks(new Date("2027-01-04T15:00:00+01:00"))).toEqual([{ campaign: "ready", channel: "push" }]);
  });

  it("pendant l'envoi, ou un autre jour : rien", () => {
    expect(watchChecks(new Date("2026-12-29T10:30:00+01:00"))).toEqual([]);
    expect(watchChecks(new Date("2026-12-27T15:00:00+01:00"))).toEqual([]);
    expect(watchChecks(new Date("2027-12-26T15:00:00+01:00"))).toEqual([]);
  });
});

describe("reminderKey", () => {
  it("une clé par campagne, canal et compte", () => {
    expect(reminderKey("reminder", "email", "u1")).toBe("recap:2026:reminder:email:u1");
    expect(reminderKey("ready", "push", "u1")).not.toBe(reminderKey("reminder", "push", "u1"));
  });
});

const mailRecipient = (userId: string, message: RecapRecipient["message"] = "season", locale: RecapRecipient["locale"] = "fr"): RecapRecipient => ({
  userId,
  message,
  locale,
  email: `${userId}@example.com`,
  devices: [],
});

function fakeDeps(overrides: Partial<CampaignDeps> = {}) {
  const claimed = new Set<string>();
  const deps: CampaignDeps = {
    claim: vi.fn(async (key: string) => {
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    }),
    sendEmail: vi.fn(async () => undefined),
    sendPush: vi.fn(async () => ({ ok: true, invalid: false, status: 200 })),
    release: vi.fn(async (key: string) => {
      claimed.delete(key);
    }),
    removeTokens: vi.fn(async () => undefined),
    pause: vi.fn(async () => undefined),
    ...overrides,
  };
  return deps;
}

describe("runRecapCampaign", () => {
  it("simulation : compte par message et par langue, n'envoie rien", async () => {
    const deps = fakeDeps();
    const totals = await runRecapCampaign({
      campaign: "reminder",
      channel: "email",
      mode: "simulation",
      recipients: [mailRecipient("a"), mailRecipient("b", "empty", "en"), mailRecipient("c", "locker")],
      deps,
    });
    expect(totals).toMatchObject({ accounts: 3, sent: 0, byMessage: { season: 1, empty: 1, locker: 1 }, byLocale: { fr: 2, en: 1 } });
    expect(deps.claim).not.toHaveBeenCalled();
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });

  it("deux lancements : un seul e-mail par compte", async () => {
    const deps = fakeDeps();
    const input = { campaign: "reminder" as const, channel: "email" as const, mode: "apply" as const, recipients: [mailRecipient("a"), mailRecipient("b")], deps };
    expect((await runRecapCampaign(input)).sent).toBe(2);
    const second = await runRecapCampaign(input);
    expect(second).toMatchObject({ sent: 0, alreadySent: 2 });
    expect(deps.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("adresse refusée : le compte reste marqué, il n'est pas relancé", async () => {
    const deps = fakeDeps({ sendEmail: vi.fn(async () => { throw new AddressRefusedError("resend:validation_error 422"); }) });
    const input = { campaign: "reminder" as const, channel: "email" as const, mode: "apply" as const, recipients: [mailRecipient("a")], deps };
    expect(await runRecapCampaign(input)).toMatchObject({ sent: 0, failed: 1, errors: { "resend:validation_error 422": 1 } });
    expect(await runRecapCampaign(input)).toMatchObject({ failed: 0, alreadySent: 1 });
    expect(deps.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("Redis en panne : arrêt avant tout envoi", async () => {
    const deps = fakeDeps({ claim: vi.fn(async () => { throw new Error("redis down"); }) });
    await expect(
      runRecapCampaign({ campaign: "reminder", channel: "email", mode: "apply", recipients: [mailRecipient("a")], deps })
    ).rejects.toThrow();
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });

  it("e-mail dans la langue du compte, avec le lien de désinscription en en-tête", async () => {
    const deps = fakeDeps();
    await runRecapCampaign({ campaign: "reminder", channel: "email", mode: "apply", recipients: [mailRecipient("a", "locker", "de")], deps });
    const [to, mail] = vi.mocked(deps.sendEmail).mock.calls[0];
    expect(to).toBe("a@example.com");
    expect(mail.html).toContain('lang="de"');
    expect(mail.unsubscribeUrl).toContain("/api/unsubscribe?userId=a&token=");
  });

  it("push : un message par appareil, dans sa langue, sans type (toutes les versions de l'app s'ouvrent normalement)", async () => {
    const deps = fakeDeps();
    const recipient: RecapRecipient = {
      userId: "a",
      message: "season",
      locale: "fr",
      devices: [
        { token: "t1", environment: "production", locale: "en" },
        { token: "t2", environment: null, locale: null },
      ],
    };
    const totals = await runRecapCampaign({ campaign: "reminder", channel: "push", mode: "apply", recipients: [recipient], deps });
    expect(totals).toMatchObject({ sent: 1, devices: { sent: 2, failed: 0 }, byLocale: { en: 1, fr: 1 } });
    const calls = vi.mocked(deps.sendPush).mock.calls;
    expect(calls[0][1].title).toBe("Your 2026 season, on January 4");
    expect(calls[1][1].title).toBe("Ta saison 2026, le 4 janvier");
    for (const [, payload] of calls) expect(payload).not.toHaveProperty("data");
  });

  it("push : un appareil périmé est retiré, sans compter le compte en échec si un autre a reçu", async () => {
    const deps = fakeDeps({
      sendPush: vi.fn(async (token: string) =>
        token === "old" ? { ok: false, invalid: true, status: 410 } : { ok: true, invalid: false, status: 200 }
      ),
    });
    const recipient: RecapRecipient = {
      userId: "a",
      message: "empty",
      locale: "fr",
      devices: [{ token: "old", environment: "production", locale: "fr" }, { token: "new", environment: "production", locale: "fr" }],
    };
    const totals = await runRecapCampaign({ campaign: "reminder", channel: "push", mode: "apply", recipients: [recipient], deps });
    expect(totals).toMatchObject({ sent: 1, failed: 0, devices: { sent: 1, failed: 1, removed: 1 } });
    expect(deps.removeTokens).toHaveBeenCalledWith(["old"]);
  });

  it("essai : envoie sans poser de clé, l'envoi réel reste possible", async () => {
    const deps = fakeDeps();
    await runRecapCampaign({ campaign: "reminder", channel: "email", mode: "test", recipients: [mailRecipient("a")], deps });
    expect(deps.claim).not.toHaveBeenCalled();
    expect(deps.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("le 4/01 : titre différent pour « Ton vestiaire »", async () => {
    const deps = fakeDeps();
    const device = { token: "t", environment: "production", locale: "fr" };
    await runRecapCampaign({
      campaign: "ready",
      channel: "push",
      mode: "apply",
      recipients: [
        { userId: "a", message: "season", locale: "fr", devices: [device] },
        { userId: "b", message: "locker", locale: "fr", devices: [device] },
      ],
      deps,
    });
    const titles = vi.mocked(deps.sendPush).mock.calls.map(([, payload]) => payload.title);
    expect(titles).toEqual(["Ta saison 2026 est prête", "Ton vestiaire est prêt"]);
  });

  it("chaque e-mail porte une clé d'idempotence Resend propre au compte, à la campagne et au jour", async () => {
    const deps = fakeDeps();
    await runRecapCampaign({
      campaign: "reminder",
      channel: "email",
      mode: "apply",
      recipients: [mailRecipient("a"), mailRecipient("b")],
      deps,
      now: new Date("2026-12-16T10:00:00+01:00"),
    });
    const keys = vi.mocked(deps.sendEmail).mock.calls.map((call) => call[2]);
    // Un envoi refusé pour quota repart un autre jour avec une clé neuve.
    expect(keys).toEqual(["recap-2026-reminder-email-a-2026-12-16", "recap-2026-reminder-email-b-2026-12-16"]);
  });

  it("limite du jour : au plus `limit` comptes servis, le reste est compté", async () => {
    const deps = fakeDeps();
    await deps.claim("recap:2026:reminder:email:a");
    const totals = await runRecapCampaign({
      campaign: "reminder",
      channel: "email",
      mode: "apply",
      recipients: [mailRecipient("a"), mailRecipient("b"), mailRecipient("c"), mailRecipient("d")],
      deps,
      limit: 2,
    });
    // « a » était déjà servi : il ne compte pas dans la limite.
    expect(totals).toMatchObject({ sent: 2, alreadySent: 1, remaining: 1 });
    expect(vi.mocked(deps.sendEmail).mock.calls.map((call) => call[0])).toEqual(["b@example.com", "c@example.com"]);
  });

  it("quota ou clé Resend refusés : rien n'est parti, la clé est libérée et l'envoi s'arrête", async () => {
    const deps = fakeDeps({
      sendEmail: vi.fn(async () => {
        throw new CampaignStop("resend:daily_quota_exceeded");
      }),
    });
    const input = { campaign: "reminder" as const, channel: "email" as const, mode: "apply" as const, recipients: [mailRecipient("a"), mailRecipient("b")], deps };
    expect(await runRecapCampaign(input)).toMatchObject({ sent: 0, failed: 0, remaining: 2, stopped: "resend:daily_quota_exceeded" });
    expect(deps.sendEmail).toHaveBeenCalledTimes(1);
    expect(deps.release).toHaveBeenCalledWith("recap:2026:reminder:email:a");
    // Une fois le quota rétabli, le compte reçoit son e-mail.
    vi.mocked(deps.sendEmail).mockResolvedValue(undefined);
    expect(await runRecapCampaign(input)).toMatchObject({ sent: 2, remaining: 0 });
  });

  it("clé APNs refusée (403) : rien n'est parti, la clé est libérée et l'envoi s'arrête", async () => {
    const deps = fakeDeps({ sendPush: vi.fn(async () => ({ ok: false, invalid: false, status: 403, reason: "InvalidProviderToken" })) });
    const device = { token: "t", environment: "production", locale: "fr" };
    const totals = await runRecapCampaign({
      campaign: "reminder",
      channel: "push",
      mode: "apply",
      recipients: [{ userId: "a", message: "season", locale: "fr", devices: [device] }, { userId: "b", message: "season", locale: "fr", devices: [device] }],
      deps,
    });
    expect(totals).toMatchObject({ sent: 0, remaining: 2, stopped: "apns:403 InvalidProviderToken" });
    expect(deps.release).toHaveBeenCalledWith("recap:2026:reminder:push:a");
    expect(deps.sendPush).toHaveBeenCalledTimes(1);
  });

  it("limite de temps ou interrupteur : arrêt entre deux comptes, le reste est compté", async () => {
    const deps = fakeDeps();
    let checks = 0;
    const totals = await runRecapCampaign({
      campaign: "reminder",
      channel: "email",
      mode: "apply",
      recipients: [mailRecipient("a"), mailRecipient("b"), mailRecipient("c")],
      deps,
      keepGoing: async () => ++checks <= 2,
    });
    expect(totals).toMatchObject({ sent: 2, remaining: 1 });
    expect(deps.sendEmail).toHaveBeenCalledTimes(2);
  });

  const fiveMails = () => ["a", "b", "c", "d", "e"].map((id) => mailRecipient(id));
  const refused = () => new AddressRefusedError("resend:validation_error 422");
  const run = (deps: CampaignDeps) => runRecapCampaign({ campaign: "reminder", channel: "email", mode: "apply", recipients: fiveMails(), deps });

  it("cas du 16/12 : erreur qui n'est pas un refus d'adresse : arrêt au premier compte, personne n'est marqué", async () => {
    const deps = fakeDeps({ sendEmail: vi.fn(async () => { throw new Error("resend:sans-name 422"); }) });
    const totals = await run(deps);
    expect(totals).toMatchObject({ sent: 0, failed: 0, remaining: 5, stopped: "resend:sans-name 422" });
    expect(deps.sendEmail).toHaveBeenCalledTimes(1);
    expect(deps.release).toHaveBeenCalledWith(reminderKey("reminder", "email", "a"));
    expect(await deps.claim(reminderKey("reminder", "email", "a"))).toBe(true);
  });

  it("erreur avant l'envoi (e-mail impossible à construire) : arrêt sans marquer", async () => {
    const deps = fakeDeps({ sendEmail: vi.fn(async () => { throw new TypeError("x is undefined"); }) });
    expect(await run(deps)).toMatchObject({ sent: 0, failed: 0, remaining: 5, stopped: "erreur avant l'envoi" });
    expect(deps.release).toHaveBeenCalledTimes(1);
  });

  it("les 3 premiers e-mails du passage refusés : arrêt (comptes gardés : ce sont des refus d'adresse)", async () => {
    const deps = fakeDeps({ sendEmail: vi.fn(async () => { throw refused(); }) });
    const totals = await run(deps);
    expect(totals).toMatchObject({ sent: 0, failed: 3, remaining: 2, stopped: "resend:3 premiers e-mails refusés" });
    expect(deps.sendEmail).toHaveBeenCalledTimes(3);
    expect(FAILURE_STREAK_STOP).toBe(3);
  });

  it("refus d'adresse après un premier envoi réussi : échecs du compte, sans arrêt", async () => {
    let calls = 0;
    const deps = fakeDeps({
      sendEmail: vi.fn(async () => {
        if (++calls !== 1) throw refused();
      }),
    });
    const totals = await run(deps);
    expect(totals).toMatchObject({ sent: 1, failed: 4, remaining: 0 });
    expect(totals.stopped).toBeUndefined();
    expect(deps.release).not.toHaveBeenCalled();
  });

  it("essai : sans clé d'idempotence, plusieurs messages de suite sur le même compte partent tous", async () => {
    const deps = fakeDeps();
    for (const message of ["season", "locker", "empty"] as const) {
      await runRecapCampaign({ campaign: "reminder", channel: "email", mode: "test", recipients: [mailRecipient("a", message)], deps });
    }
    expect(vi.mocked(deps.sendEmail).mock.calls.map((call) => call[2])).toEqual([undefined, undefined, undefined]);
    expect(deps.claim).not.toHaveBeenCalled();
  });

  it("refuse un e-mail le 4/01 (push seulement)", async () => {
    await expect(
      runRecapCampaign({ campaign: "ready", channel: "email", mode: "simulation", recipients: [], deps: fakeDeps() })
    ).rejects.toThrow();
  });
});
