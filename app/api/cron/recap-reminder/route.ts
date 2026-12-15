import { cronRecapCampaign } from "@/lib/recap/messages-cron";
import { recapCronRoute } from "@/lib/recap/cron-route";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Rappel du récap, à 10h, 10h20 et 10h40 (Paris) du 15/12 au 29/12 : e-mails à 70 par jour, départ calculé
 * pour finir le 29/12 ; push le 26/12. Chaque appel reprend le précédent.
 */
export const GET = recapCronRoute("GET /api/cron/recap-reminder", () => cronRecapCampaign("reminder"));
