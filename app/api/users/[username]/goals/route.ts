import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRequestLocale } from "@/lib/request-locale";
import { goalAccess } from "@/lib/goals/visibility";
import { publicGoals } from "@/lib/goals/service";
import { guard, serverError } from "@/lib/goals/http";

/**
 * Objectifs publics d'un membre (profil public). Même règle que sa collection :
 * blocage 403, compte privé réservé aux abonnés, puis objectifs privés exclus.
 */
export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { username: raw } = await params;
    const target = await prisma.user.findUnique({ where: { username: raw.toLowerCase() }, select: { id: true, isPrivate: true } });
    if (!target) return NextResponse.json({ error: "Utilisateur introuvable", code: "USER_NOT_FOUND" }, { status: 404 });

    const access = await goalAccess(g.user.id, target);
    if (access === "blocked") return NextResponse.json({ error: "Accès bloqué", code: "ACCESS_BLOCKED" }, { status: 403 });
    if (access === "private") return NextResponse.json({ error: "Profil privé", code: "PROFILE_PRIVATE" }, { status: 403 });

    const goals = await publicGoals(target.id, { locale: getRequestLocale(request), today: new Date() });
    return NextResponse.json({ goals });
  } catch (error) {
    return serverError(error);
  }
}
