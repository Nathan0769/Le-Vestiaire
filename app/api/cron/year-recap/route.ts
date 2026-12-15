import { recapCronRoute } from "@/lib/recap/cron-route";
import { cronYearRecap } from "@/lib/recap/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Calcul unique du 1er janvier 2027, 0h05 à Paris, après la répétition automatique de 23h. */
export const GET = recapCronRoute("GET /api/cron/year-recap", cronYearRecap);
