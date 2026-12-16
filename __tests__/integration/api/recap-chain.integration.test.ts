import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { POST as arm } from "@/app/api/admin/recap/arm/route";
import { POST as sendEmailsNow } from "@/app/api/admin/recap/send-emails/route";
import { POST as unsent } from "@/app/api/admin/recap/unsent/route";
import { POST as testSend } from "@/app/api/admin/recap/test-send/route";
import { GET as readyCron } from "@/app/api/cron/recap-ready/route";
import { GET as reminderCron } from "@/app/api/cron/recap-reminder/route";
import { GET as watchCron } from "@/app/api/cron/recap-watch/route";
import { GET as computeCron } from "@/app/api/cron/year-recap/route";
import { GET as catchUpCron } from "@/app/api/cron/year-recap-catchup/route";
import { GET as rehearsalCron } from "@/app/api/cron/year-recap-rehearse/route";
import { requireRole } from "@/lib/check-permission";
import { resend } from "@/lib/email";
import { sendApns } from "@/lib/push/apns";
import { checkRateLimit } from "@/lib/rate-limit";
import { reportError } from "@/lib/report-error";
import "@/__tests__/setup.integration";

/**
 * Répétition de toute la chaîne automatique (décision du 15/12), dates simulées : chaque cron est
 * appelé par sa route, à l'heure où Vercel l'appellera. Seuls Redis, Resend et APNs sont en mémoire.
 */

const memory = vi.hoisted(() => ({ keys: new Map<string, unknown>(), hashes: new Map<string, Map<string, number>>() }));

vi.mock("@/lib/redis", () => {
  const { keys, hashes } = memory;
  const hincrby = (key: string, field: string, n: number) => {
    const hash = hashes.get(key) ?? new Map<string, number>();
    hash.set(field, (hash.get(field) ?? 0) + n);
    hashes.set(key, hash);
  };
  return {
    redis: {
      set: async (key: string, value: unknown, options?: { nx?: boolean }) => {
        if (options?.nx && keys.has(key)) return null;
        keys.set(key, value);
        return "OK";
      },
      del: async (...list: string[]) => list.filter((key) => keys.delete(key)).length,
      scan: async (_cursor: number, options: { match: string }) => [0, [...keys.keys()].filter((k) => k.startsWith(options.match.replace(/\*$/, "")))],
      incr: async (key: string) => {
        const next = Number(keys.get(key) ?? 0) + 1;
        keys.set(key, next);
        return next;
      },
      expire: async () => 1,
      exists: async (key: string) => Number(keys.has(key)),
      mget: async (...list: string[]) => list.map((key) => keys.get(key) ?? null),
      hgetall: async (key: string) => (hashes.has(key) ? Object.fromEntries(hashes.get(key)!) : null),
      pipeline: () => {
        const steps: (() => void)[] = [];
        const pipe = {
          hincrby: (key: string, field: string, n: number) => (steps.push(() => hincrby(key, field, n)), pipe),
          expire: () => pipe,
          exec: async () => steps.forEach((step) => step()),
        };
        return pipe;
      },
    },
  };
});
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  resend: { emails: { send: vi.fn(async () => ({ data: { id: "e" }, error: null })) } },
}));
vi.mock("@/lib/push/apns", () => ({ apnsConfigured: () => true, sendApns: vi.fn(async () => ({ ok: true, invalid: false, status: 200 })) }));
vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/check-permission", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));
vi.mock("@/lib/rate-limit", () => ({
  moderateRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test"),
  checkRateLimit: vi.fn(),
}));

const SECRET = "secret-de-test";
const at = (date: string) => vi.setSystemTime(new Date(date));
const tick = async (route: (request: Request) => Promise<Response>, date: string) => {
  at(date);
  const response = await route(new Request("http://localhost/api/cron", { headers: { Authorization: `Bearer ${SECRET}` } }));
  expect(response.status).toBe(200);
  return response.json();
};
const sentMails = () => vi.mocked(resend.emails.send).mock.calls;
const sentPushes = () => vi.mocked(sendApns).mock.calls;

let jerseyIds: string[];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("CRON_SECRET", SECRET);
  memory.keys.clear();
  memory.hashes.clear();
  vi.mocked(resend.emails.send).mockClear();
  vi.mocked(sendApns).mockClear();
  vi.mocked(reportError).mockClear();
  vi.mocked(requireRole).mockResolvedValue({ error: null, session: { user: { id: "nathan" } } } as never);
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0 });
  await prismaTest.yearRecapRun.deleteMany();
  const club = await createTestClub((await createTestLeague()).id);
  jerseyIds = [];
  for (let i = 0; i < 3; i++) jerseyIds.push((await createTestJersey(club.id, { variant: 200 + i })).id);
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

/** Cinq profils de membres, créés en 2025. */
async function members() {
  const make = async (name: string, data: object, added: Date[], device?: string) => {
    const user = await createTestUser({ username: name, email: `${name}@example.com`, createdAt: new Date("2025-03-01"), ...data });
    for (const [i, createdAt] of added.entries()) {
      await prismaTest.userJersey.create({ data: { userId: user.id, jerseyId: jerseyIds[i % 3], condition: "GOOD", createdAt } });
    }
    if (device) await prismaTest.pushToken.create({ data: { userId: user.id, token: `tok-${name}`, platform: "ios", environment: "production", locale: device } });
    return user;
  };
  const june = new Date("2026-06-01T12:00:00Z");
  return {
    saison: await make("saison", { locale: "fr" }, [june, june], "fr"),
    vestiaire: await make("vestiaire", { locale: "en" }, [new Date("2025-06-01T12:00:00Z")], "en"),
    vide: await make("vide", { locale: "de" }, []),
    sansmail: await make("sansmail", { emailMarketing: false }, [june], "it"),
    banni: await make("banni", { banned: true }, [june], "fr"),
  };
}

async function armOn15th() {
  at("2026-12-15T18:00:00+01:00");
  expect((await arm()).status).toBe(200);
}

describe("chaîne complète, du 15/12 au 4/01", () => {
  it("armé une fois : tout part seul, une seule fois, sans aucune alerte", async () => {
    const m = await members();
    await armOn15th();

    // 16/12 : trois e-mails tiennent largement avant le 29/12, rien ne part encore.
    expect(await tick(reminderCron, "2026-12-16T10:00:00+01:00")).toMatchObject({
      decision: "SEND",
      channels: [{ channel: "email", waiting: true, sent: 0 }],
    });

    // 26/12 : le push, en deux créneaux, le second ne renvoie rien.
    expect(await tick(reminderCron, "2026-12-26T10:00:00+01:00")).toMatchObject({
      decision: "SEND",
      channels: [{ channel: "push", done: true, sent: 3 }, { channel: "email", waiting: true }],
    });
    await tick(reminderCron, "2026-12-26T10:20:00+01:00");
    expect(sentPushes().map(([token]) => token).sort()).toEqual(["tok-saison", "tok-sansmail", "tok-vestiaire"]);
    expect(sentPushes().map(([, payload]) => payload.title)).toContain("Your 2026 season, on January 4");
    for (const [, payload] of sentPushes()) expect(payload).not.toHaveProperty("data");
    expect(await tick(watchCron, "2026-12-26T15:00:00+01:00")).toEqual({ missing: [] });
    expect(sentMails()).toHaveLength(0);

    // 29/12, dernier jour : les e-mails, « Ta saison » d'abord, une seule fois.
    expect(await tick(reminderCron, "2026-12-29T10:00:00+01:00")).toMatchObject({
      decision: "SEND",
      channels: [{ channel: "email", done: true, sent: 3 }],
    });
    await tick(reminderCron, "2026-12-29T10:20:00+01:00");
    expect(sentMails().map(([payload]) => payload.to)).toEqual(["saison@example.com", "vestiaire@example.com", "vide@example.com"]);
    const mails = new Map(sentMails().map(([payload, options]) => [payload.to as string, { payload, options }]));
    expect(mails.get("saison@example.com")?.payload.subject).toBe("Ajoute tes cadeaux avant le 31 pour qu'ils comptent");
    expect(mails.get("vestiaire@example.com")?.payload.subject).toBe("Add a shirt before the 31st to get your 2026 season");
    expect(mails.get("vide@example.com")?.payload.subject).toBe("Füge vor dem 31. ein Trikot hinzu, um deine Saison 2026 zu bekommen");
    expect(mails.get("saison@example.com")?.payload.headers?.["List-Unsubscribe"]).toContain(`/api/unsubscribe?userId=${m.saison.id}&token=`);
    expect(mails.get("saison@example.com")?.options).toEqual({ idempotencyKey: `recap-2026-reminder-email-${m.saison.id}-2026-12-29` });
    expect(await tick(watchCron, "2026-12-29T15:00:00+01:00")).toEqual({ missing: [] });

    // 31/12 et 1/01 : répétition, calcul, reprise sans objet.
    expect(await tick(rehearsalCron, "2026-12-31T23:00:00+01:00")).toMatchObject({ decision: "RUN", errors: 0 });
    expect(await tick(computeCron, "2027-01-01T00:05:00+01:00")).toMatchObject({ decision: "RUN", status: "DONE", written: 3 });
    for (const day of [1, 2, 3]) expect(await tick(catchUpCron, `2027-01-0${day}T06:00:00+01:00`)).toEqual({ decision: "DONE" });

    // 4/01 : push « prête » aux trois récaps, une seule fois.
    vi.mocked(sendApns).mockClear();
    await tick(readyCron, "2027-01-04T12:00:00+01:00");
    await tick(readyCron, "2027-01-04T12:10:00+01:00");
    const ready = new Map(sentPushes().map(([token, payload]) => [token, payload.title]));
    expect(Object.fromEntries(ready)).toEqual({
      "tok-saison": "Ta saison 2026 est prête",
      "tok-vestiaire": "Your locker is ready",
      "tok-sansmail": "La tua stagione 2026 è pronta",
    });
    expect(await tick(watchCron, "2027-01-04T15:00:00+01:00")).toEqual({ missing: [] });

    expect(reportError).not.toHaveBeenCalled();
    expect(sentMails()).toHaveLength(3);
  });

  it("le cron de 0h05 ne passe pas : la reprise de 6h calcule, le push du 4/01 part quand même", async () => {
    await members();
    await armOn15th();
    await tick(rehearsalCron, "2026-12-31T23:00:00+01:00");
    expect(await tick(catchUpCron, "2027-01-01T06:00:00+01:00")).toMatchObject({ decision: "RUN", status: "DONE", written: 3 });
    expect(await tick(readyCron, "2027-01-04T12:00:00+01:00")).toMatchObject({ decision: "SEND", channels: [{ channel: "push", sent: 3 }] });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("jamais armé : rien ne part, et chaque étape le signale", async () => {
    await members();
    await tick(reminderCron, "2026-12-26T10:00:00+01:00");
    await tick(watchCron, "2026-12-26T15:00:00+01:00");
    await tick(rehearsalCron, "2026-12-31T23:00:00+01:00");
    await tick(computeCron, "2027-01-01T00:05:00+01:00");
    await tick(catchUpCron, "2027-01-01T06:00:00+01:00");
    await tick(readyCron, "2027-01-04T12:00:00+01:00");
    expect([sentMails().length, sentPushes().length, await prismaTest.yearRecap.count()]).toEqual([0, 0, 0]);
    const contexts = new Set(vi.mocked(reportError).mock.calls.map(([context]) => context));
    expect([...contexts].sort()).toEqual([
      "recap-auto/catchup",
      "recap-auto/compute",
      "recap-auto/ready",
      "recap-auto/rehearsal",
      "recap-auto/reminder",
      "recap-auto/watch",
    ]);
  });
});

describe("bouton « Envoyer un essai sur mon compte »", () => {
  it("sur le seul compte du superadmin, sans marquer personne ni entamer les e-mails du jour ; 3 essais par jour", async () => {
    const people = await members();
    const admin = await createTestUser({ role: "superadmin", email: "admin@example.com", emailMarketing: false });
    await prismaTest.pushToken.create({ data: { userId: admin.id, token: "tok-admin", platform: "ios", environment: "production", locale: "fr" } });
    vi.mocked(requireRole).mockResolvedValue({ error: null, session: { user: { id: admin.id } } } as never);
    await armOn15th();

    at("2026-12-15T21:00:00+01:00");
    const response = await testSend();
    expect(response.status).toBe(200);
    expect((await response.json()).results.every((r: { sent: boolean }) => r.sent)).toBe(true);
    expect(sentMails().map(([mail]) => mail.to)).toEqual(["admin@example.com", "admin@example.com", "admin@example.com"]);
    expect(sentMails().every((call) => call[1] === undefined)).toBe(true);
    expect(sentPushes().map(([token]) => token)).toEqual(["tok-admin", "tok-admin"]);
    expect([...memory.keys.keys()].filter((key) => key.startsWith("recap:2026:reminder:") || key.startsWith("recap:2026:ready:"))).toEqual([]);
    expect(memory.hashes.size).toBe(0);

    // Le vrai rappel part ensuite normalement (ici le 29/12, départ calculé pour 3 comptes).
    vi.mocked(resend.emails.send).mockClear();
    await tick(reminderCron, "2026-12-29T10:00:00+01:00");
    expect(sentMails().map(([mail]) => mail.to)).toContain(people.saison.email);
    expect(reportError).not.toHaveBeenCalled();

    at("2026-12-15T21:05:00+01:00");
    expect((await testSend()).status).toBe(200);
    expect((await testSend()).status).toBe(200);
    expect((await testSend()).status).toBe(429);
  });

  it("réservé au superadmin, vérifié côté serveur", async () => {
    vi.mocked(requireRole).mockResolvedValue({ error: new Response(null, { status: 403 }), session: null } as never);
    expect((await testSend()).status).toBe(403);
    expect(requireRole).toHaveBeenLastCalledWith(["superadmin"]);
    expect(sentMails()).toHaveLength(0);
    expect(sentPushes()).toHaveLength(0);
  });
});

describe("incident du 16/12 : domaine Resend perdu, puis bouton « Envoyer les e-mails du jour maintenant »", () => {
  it("refus sans name au créneau du cron : personne n'est marqué ; domaine rétabli : le bouton envoie, sans doublon", async () => {
    const people = await members();
    await armOn15th();
    vi.mocked(resend.emails.send).mockResolvedValue({ data: null, error: { message: "The domain is not verified", statusCode: 422 } } as never);
    await tick(reminderCron, "2026-12-29T10:00:00+01:00");
    expect(vi.mocked(reportError).mock.calls.map(([, error]) => (error as Error).message)).toEqual([
      "Rappel par e-mail arrêté : resend:sans-name 422",
    ]);
    expect([...memory.keys.keys()].filter((key) => /^recap:2026:reminder:email:[^:]+$/.test(key) && !key.endsWith(":lock"))).toEqual([]);

    vi.mocked(resend.emails.send).mockResolvedValue({ data: { id: "e" }, error: null } as never);
    vi.mocked(resend.emails.send).mockClear();
    at("2026-12-29T15:00:00+01:00");
    const response = await sendEmailsNow();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sent: 3, message: "3 e-mails envoyés, 0 adresses refusées, 0 en attente" });
    expect(sentMails().map(([mail]) => mail.to).sort()).toEqual([people.saison.email, people.vestiaire.email, people.vide.email].sort());

    // Second clic : déjà servis, rien ne repart.
    expect(await (await sendEmailsNow()).json()).toMatchObject({ sent: 0 });
    expect(sentMails()).toHaveLength(3);
  });

  it("refusé hors de 9h-21h, non armé, ou sans être superadmin", async () => {
    await members();
    at("2026-12-29T15:00:00+01:00");
    expect(await (await sendEmailsNow()).json()).toEqual({ error: "Envois non armés" });
    await armOn15th();
    at("2026-12-29T22:00:00+01:00");
    expect((await sendEmailsNow()).status).toBe(409);
    vi.mocked(requireRole).mockResolvedValue({ error: new Response(null, { status: 403 }), session: null } as never);
    at("2026-12-29T15:00:00+01:00");
    expect((await sendEmailsNow()).status).toBe(403);
    expect(sentMails()).toHaveLength(0);
  });
});

describe("route du bilan des comptes marqués sans e-mail", () => {
  const call = (body: object) => unsent(new Request("http://localhost/api/admin/recap/unsent", { method: "POST", body: JSON.stringify(body) }));

  it("bilan puis remise à servir, sur les vraies clés et compteurs ; superadmin seulement", async () => {
    at("2026-12-16T15:00:00+01:00");
    memory.keys.set("recap:2026:reminder:email:u1", 1);
    memory.keys.set("recap:2026:reminder:email:u2", 1);
    memory.hashes.set("recap:2026:reminder:email:days", new Map([["2026-12-16", 2]]));
    memory.hashes.set("recap:2026:reminder:email:totals", new Map([["sent", 0], ["failed", 2]]));

    expect(await (await call({})).json()).toEqual({ day: "2026-12-16", sent: 0, failed: 2, dayCount: 2, claimed: 2, allowed: true, released: 0 });
    expect(memory.keys.size).toBe(2);
    expect(await (await call({ apply: true })).json()).toMatchObject({ released: 2 });
    expect(memory.keys.size).toBe(0);
    expect(memory.hashes.get("recap:2026:reminder:email:days")?.get("2026-12-16")).toBe(0);

    vi.mocked(requireRole).mockResolvedValue({ error: new Response(null, { status: 403 }), session: null } as never);
    expect((await call({ apply: true })).status).toBe(403);
  });
});
