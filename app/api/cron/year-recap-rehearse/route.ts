import { recapCronRoute } from "@/lib/recap/cron-route";
import { cronRehearseYearRecap } from "@/lib/recap/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Répétition automatique du 31/12 à 23h (Paris), en lecture seule. */
export const GET = recapCronRoute("GET /api/cron/year-recap-rehearse", cronRehearseYearRecap);
