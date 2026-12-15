import { recapCronRoute } from "@/lib/recap/cron-route";
import { cronCatchUpYearRecap } from "@/lib/recap/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Reprise automatique des 1/01, 2/01 et 3/01 à 6h (Paris) : ajoute ce qui manque. */
export const GET = recapCronRoute("GET /api/cron/year-recap-catchup", cronCatchUpYearRecap);
