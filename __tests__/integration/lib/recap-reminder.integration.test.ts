import { beforeEach, describe, expect, it } from "vitest";
import { prismaTest } from "@/__tests__/helpers/db";
import { createTestClub, createTestJersey, createTestLeague, createTestUser } from "@/__tests__/helpers/fixtures";
import { findRecapRecipients, findTestRecipient } from "@/lib/recap/reminder-send";
import "@/__tests__/setup.integration";

const SEND = new Date("2026-12-26T10:00:00+01:00");
let jerseyId: string;

beforeEach(async () => {
  const club = await createTestClub((await createTestLeague()).id);
  jerseyId = (await createTestJersey(club.id)).id;
});

const add = (userId: string, createdAt: string) =>
  prismaTest.userJersey.create({ data: { userId, jerseyId, condition: "GOOD", createdAt: new Date(createdAt) } });
const device = (userId: string, token: string, locale: string | null = null, platform = "ios") =>
  prismaTest.pushToken.create({ data: { userId, token, platform, environment: "production", locale } });
const byUser = (list: { userId: string }[]) => new Map(list.map((r) => [r.userId, r]));

describe("findRecapRecipients, rappel du 26/12", () => {
  it("e-mail : trois messages, dans la langue du compte", async () => {
    const season = await createTestUser({ locale: "de", createdAt: new Date("2025-03-01") });
    const locker = await createTestUser({ locale: null, createdAt: new Date("2025-03-01") });
    const empty = await createTestUser({ locale: "xx", createdAt: new Date("2025-03-01") });
    await add(season.id, "2026-12-24T20:00:00+01:00");
    await add(locker.id, "2025-11-01T12:00:00Z");
    await add(locker.id, "2025-12-31T23:59:00+01:00");

    const found = byUser(await findRecapRecipients("reminder", "email", SEND));
    expect(found.get(season.id)).toMatchObject({ message: "season", locale: "de", email: season.email });
    expect(found.get(locker.id)).toMatchObject({ message: "locker", locale: "fr" });
    expect(found.get(empty.id)).toMatchObject({ message: "empty", locale: "fr" });
  });

  it("e-mail : bannis, e-mails refusés et relance « collection vide » du jour exclus", async () => {
    const banned = await createTestUser({ banned: true });
    const optOut = await createTestUser({ emailMarketing: false });
    // Inscrit il y a 7 jours, relance J+7 due aujourd'hui
    const due = await createTestUser({ createdAt: new Date("2026-12-19T08:00:00+01:00"), reminderStep: 1 });
    // Relance J+7 partie il y a 3 jours : il reçoit le rappel
    const past = await createTestUser({ createdAt: new Date("2026-12-16T08:00:00+01:00"), reminderStep: 7 });

    const found = byUser(await findRecapRecipients("reminder", "email", SEND));
    expect(found.has(banned.id)).toBe(false);
    expect(found.has(optOut.id)).toBe(false);
    expect(found.has(due.id)).toBe(false);
    expect(found.get(past.id)).toMatchObject({ message: "empty" });
  });

  it("push : appareils iOS des comptes qui acceptent les notifications", async () => {
    const yes = await createTestUser();
    const off = await createTestUser({ notificationsEnabled: false });
    const noDevice = await createTestUser();
    const android = await createTestUser();
    await device(yes.id, "t-yes", "en");
    await device(off.id, "t-off");
    await device(android.id, "t-android", null, "android");

    const found = byUser(await findRecapRecipients("reminder", "push", SEND));
    expect(found.get(yes.id)).toMatchObject({ message: "empty", devices: [{ token: "t-yes", environment: "production", locale: "en" }] });
    expect(found.has(off.id)).toBe(false);
    expect(found.has(noDevice.id)).toBe(false);
    expect(found.has(android.id)).toBe(false);
  });
});

describe("findRecapRecipients, push du 4/01", () => {
  it("seulement les récaps écrits, titre selon le type", async () => {
    const season = await createTestUser();
    const locker = await createTestUser();
    const none = await createTestUser();
    for (const [user, token] of [[season, "t1"], [locker, "t2"], [none, "t3"]] as const) await device(user.id, token);
    const recap = (userId: string, kind: "SEASON" | "LOCKER") =>
      prismaTest.yearRecap.create({ data: { userId, year: 2026, kind, dataVersion: 1, data: {}, jerseyCount: 1 } });
    await recap(season.id, "SEASON");
    await recap(locker.id, "LOCKER");

    const found = byUser(await findRecapRecipients("ready", "push", new Date("2027-01-04T11:00:00+01:00")));
    expect(found.get(season.id)).toMatchObject({ message: "season" });
    expect(found.get(locker.id)).toMatchObject({ message: "locker" });
    expect(found.has(none.id)).toBe(false);
  });
});

describe("findTestRecipient", () => {
  it("le superadmin, message et langue forcés, même sans accord marketing", async () => {
    const admin = await createTestUser({ role: "superadmin", emailMarketing: false, locale: "fr" });
    await device(admin.id, "t-admin", "fr");
    const forced = await findTestRecipient({ who: "superadmin", campaign: "reminder", channel: "push", message: "locker", locale: "pt", now: SEND });
    expect(forced).toMatchObject({ userId: admin.id, message: "locker", locale: "pt", devices: [{ token: "t-admin", locale: "pt" }] });
    const plain = await findTestRecipient({ who: admin.email, campaign: "reminder", channel: "email", now: SEND });
    expect(plain).toMatchObject({ userId: admin.id, message: "empty", locale: "fr", email: admin.email });
  });

  it("compte inconnu : rien", async () => {
    expect(await findTestRecipient({ who: "personne@example.com", campaign: "reminder", channel: "email", now: SEND })).toBeNull();
  });
});
