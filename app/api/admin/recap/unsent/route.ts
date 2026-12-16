import { NextResponse } from "next/server";
import { z } from "zod";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { releaseUnsentEmails } from "@/lib/recap/messages-cron";

const bodySchema = z.object({ apply: z.boolean().default(false) });

/** Bilan des comptes marqués sans e-mail (incident du 16/12) ; `apply` les remet à servir. */
export async function POST(request: Request) {
  return withRecapAdmin("POST /api/admin/recap/unsent", async () => {
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
    const report = await releaseUnsentEmails({ apply: parsed.data.apply });
    if ("refused" in report) return NextResponse.json({ error: "Un envoi des e-mails est en cours" }, { status: 409 });
    if (parsed.data.apply && !report.allowed) {
      return NextResponse.json({ error: "Resend a accepté des e-mails du rappel : remise à servir refusée", report }, { status: 409 });
    }
    return NextResponse.json(report);
  });
}
