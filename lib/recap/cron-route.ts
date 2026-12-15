import { NextResponse } from "next/server";
import { reportError } from "@/lib/report-error";

/**
 * Route cron du récap : `CRON_SECRET` exigé (Vercel l'envoie en `Authorization`), toute erreur
 * signalée, donc reçue dans l'e-mail quotidien des erreurs.
 */
export function recapCronRoute(context: string, job: () => Promise<object>) {
  return async function GET(request: Request) {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    try {
      return NextResponse.json(await job());
    } catch (error) {
      await reportError(context, error);
      return NextResponse.json({ error: "Erreur du cron du récap" }, { status: 500 });
    }
  };
}
