import { cronRecapWatch } from "@/lib/recap/messages-cron";
import { recapCronRoute } from "@/lib/recap/cron-route";

export const dynamic = "force-dynamic";

/** Contrôle à 15h (Paris) le 26/12 (push), le 29/12 (e-mails) et le 4/01 (push) : un envoi armé doit être terminé. */
export const GET = recapCronRoute("GET /api/cron/recap-watch", () => cronRecapWatch());
