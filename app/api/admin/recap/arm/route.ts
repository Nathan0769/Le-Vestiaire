import { NextResponse } from "next/server";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { armYearRecap } from "@/lib/recap/run";

/** Arme en une fois les envois du 26/12, le calcul du 31/12 au 3/01 et le push du 4/01. */
export async function POST() {
  return withRecapAdmin("POST /api/admin/recap/arm", async () => {
    const armedAt = await armYearRecap();
    return armedAt
      ? NextResponse.json({ armedAt: armedAt.toISOString() })
      : NextResponse.json({ error: "Trop tard : le dernier envoi automatique est passé" }, { status: 409 });
  });
}
