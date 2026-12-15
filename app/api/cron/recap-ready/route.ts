import { cronRecapCampaign } from "@/lib/recap/messages-cron";
import { recapCronRoute } from "@/lib/recap/cron-route";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Push « Ta saison 2026 est prête » du 4/01, toutes les 10 min de 12h à 12h50 (Paris). */
export const GET = recapCronRoute("GET /api/cron/recap-ready", () => cronRecapCampaign("ready"));
