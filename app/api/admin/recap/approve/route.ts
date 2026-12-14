import { NextResponse } from "next/server";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { approveYearRecap } from "@/lib/recap/run";

/** Drapeau du calcul de 0h05. Les conditions sont revérifiées ici, pas seulement à l'écran. */
export async function POST() {
  return withRecapAdmin("POST /api/admin/recap/approve", async () => {
    const blockers = await approveYearRecap();
    return blockers.length === 0
      ? NextResponse.json({ approved: true })
      : NextResponse.json({ error: "Autorisation impossible", blockers }, { status: 409 });
  });
}
