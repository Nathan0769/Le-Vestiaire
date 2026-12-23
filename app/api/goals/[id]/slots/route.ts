import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { createSlotSchema } from "@/lib/goals/rules";
import { isReadOnly, ownedGoal } from "@/lib/goals/service";
import { checkSlotTargets, slotLimitReached } from "@/lib/goals/slots";
import { goalNotCustom, goalNotFound, goalReadOnly, guard, invalidInput, readJson, serverError, slotRefusal } from "@/lib/goals/http";

/** Ajoute une case à un objectif libre : nom, maillot visé et/ou maillot de la collection placé. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id } = await params;
    const goal = await ownedGoal(id, g.user.id);
    if (!goal) return goalNotFound();
    if (goal.kind !== "CUSTOM") return goalNotCustom();
    const parsed = createSlotSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidInput();
    if (await isReadOnly(goal, g.user.id)) return goalReadOnly();
    const { label, jerseyId = null, userJerseyId = null } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      if (await slotLimitReached(tx, id)) return { ok: false as const, refusal: "GOAL_SLOT_LIMIT" as const };
      const refusal = await checkSlotTargets(tx, { userId: g.user.id, goalId: id, jerseyId, userJerseyId });
      if (refusal) return { ok: false as const, refusal };
      const last = await tx.goalSlot.findFirst({ where: { goalId: id }, orderBy: { position: "desc" }, select: { position: true } });
      const slot = await tx.goalSlot.create({
        data: { goalId: id, label, jerseyId, userJerseyId, position: (last?.position ?? -1) + 1 },
        select: { id: true, label: true, position: true, jerseyId: true, userJerseyId: true },
      });
      return { ok: true as const, slot };
    });
    if (!result.ok) return slotRefusal(result.refusal);
    return NextResponse.json({ slot: result.slot }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
