import { NextResponse } from "next/server";
import { redis } from "@/lib/redis";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { sendRecapTestMessages } from "@/lib/recap/reminder-send";
import { RECAP_YEAR } from "@/lib/recap/window";

export const maxDuration = 60;

/** Chaque essai coûte 3 e-mails sur les 100 par jour de l'offre gratuite de Resend. */
const TESTS_PER_DAY = 3;

/**
 * Essai des messages du récap sur le compte qui le demande (superadmin), avec la clé d'API de la prod :
 * 3 e-mails du rappel, push du 26/12 et du 4/01. Personne n'est marqué, hors des e-mails du jour.
 */
export async function POST() {
  return withRecapAdmin("POST /api/admin/recap/test-send", async (userId) => {
    // Jour de Resend (UTC), comme son quota.
    const key = `recap:${RECAP_YEAR}:test-sends:${new Date().toISOString().slice(0, 10)}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 2 * 24 * 60 * 60);
    if (count > TESTS_PER_DAY) {
      return NextResponse.json({ error: `${TESTS_PER_DAY} essais par jour au plus (quota Resend)` }, { status: 429 });
    }
    return NextResponse.json({ results: await sendRecapTestMessages({ userId, now: new Date() }) });
  });
}
