import { NextResponse } from "next/server";
import { requireRole } from "@/lib/check-permission";
import { checkRateLimit, getRateLimitIdentifier, moderateRateLimit } from "@/lib/rate-limit";
import { reportError } from "@/lib/report-error";

/** Routes de /admin/recap : superadmin seulement, puis limite de débit. `work` reçoit l'id du compte. */
export async function withRecapAdmin(context: string, work: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const { error, session } = await requireRole(["superadmin"]);
  if (error) return error;
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const limit = await checkRateLimit(moderateRateLimit, await getRateLimitIdentifier(session.user.id));
  if (!limit.success) return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
  try {
    return await work(session.user.id);
  } catch (err) {
    await reportError(context, err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
