import { NextResponse } from "next/server";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { rehearseYearRecap } from "@/lib/recap/run";

export const maxDuration = 300;

/** Répétition en lecture seule. Retire l'autorisation en place. */
export async function POST() {
  return withRecapAdmin("POST /api/admin/recap/rehearse", async () => {
    const totals = await rehearseYearRecap();
    return totals
      ? NextResponse.json(totals)
      : NextResponse.json({ error: "Un calcul est en cours, ou le récap est déjà ouvert" }, { status: 409 });
  });
}
