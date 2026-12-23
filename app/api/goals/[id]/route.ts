import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRequestLocale } from "@/lib/request-locale";
import { patchGoalSchema } from "@/lib/goals/rules";
import { goalDetail, isReadOnly, ownedGoal } from "@/lib/goals/service";
import { goalNotFound, goalReadOnly, guard, invalidInput, readJson, serverError } from "@/lib/goals/http";

type Params = { params: Promise<{ id: string }> };

/** Détail d'un objectif, pour son propriétaire ou un visiteur autorisé (même règle que la collection). */
export async function GET(request: Request, { params }: Params) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id } = await params;
    const result = await goalDetail(id, g.user.id, { locale: getRequestLocale(request), today: new Date() });
    switch (result.status) {
      case "ok":
        return NextResponse.json({ goal: result.goal });
      case "not_found":
        return goalNotFound();
      case "blocked":
        return NextResponse.json({ error: "Accès bloqué", code: "ACCESS_BLOCKED" }, { status: 403 });
      case "private":
        return NextResponse.json({ error: "Profil privé", code: "PROFILE_PRIVATE" }, { status: 403 });
    }
  } catch (error) {
    return serverError(error);
  }
}

/** Titre (objectif libre) et visibilité. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id } = await params;
    const goal = await ownedGoal(id, g.user.id);
    if (!goal) return goalNotFound();
    const parsed = patchGoalSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidInput();
    if (parsed.data.title !== undefined && goal.kind !== "CUSTOM") return invalidInput();
    if (await isReadOnly(goal, g.user.id)) return goalReadOnly();

    const updated = await prisma.goal.update({
      where: { id },
      data: parsed.data,
      select: { id: true, title: true, isPublic: true },
    });
    return NextResponse.json(updated);
  } catch (error) {
    return serverError(error);
  }
}

/** Ne plus suivre : supprime l'objectif et ses cases. Permis même en lecture seule. */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id } = await params;
    const goal = await ownedGoal(id, g.user.id);
    if (!goal) return goalNotFound();
    await prisma.goal.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
