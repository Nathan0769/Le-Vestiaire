import { NextResponse } from "next/server";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { sendRecapEmailsNow, type ManualSendRefusal } from "@/lib/recap/messages-cron";

export const maxDuration = 300;

const REFUSALS: Record<ManualSendRefusal, string> = {
  NOT_ARMED: "Envois non armés",
  DISABLED: "Automatique coupé",
  OUTSIDE_HOURS: "Envoi à la main de 9h à 21h seulement (heure de Paris)",
  BUSY: "Un envoi des e-mails est déjà en cours",
};

/** Bouton « Envoyer les e-mails du jour maintenant » : même passage que le cron, même plafond du jour. */
export async function POST() {
  return withRecapAdmin("POST /api/admin/recap/send-emails", async () => {
    const outcome = await sendRecapEmailsNow();
    if ("refused" in outcome) return NextResponse.json({ error: REFUSALS[outcome.refused] }, { status: 409 });
    const { sent, failed, remaining, stopped, waiting } = outcome.result;
    const message = waiting
      ? "Rien à envoyer maintenant : plafond du jour atteint, quota Resend ou départ prévu plus tard"
      : stopped
        ? `${sent} e-mails envoyés, puis arrêt : ${stopped}`
        : `${sent} e-mails envoyés, ${failed} adresses refusées, ${remaining} en attente`;
    return NextResponse.json({ ...outcome.result, message });
  });
}
