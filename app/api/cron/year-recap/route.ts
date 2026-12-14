import { NextResponse } from "next/server";
import { cronYearRecap } from "@/lib/recap/run";
import { reportError } from "@/lib/report-error";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Calcul unique du 1er janvier 2027, 0h05 à Paris. Ne fait rien sans le drapeau de /admin/recap. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    return NextResponse.json(await cronYearRecap());
  } catch (error) {
    await reportError("GET /api/cron/year-recap", error);
    return NextResponse.json({ error: "Erreur lors du calcul des récaps" }, { status: 500 });
  }
}
