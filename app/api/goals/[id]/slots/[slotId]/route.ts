import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { patchSlotSchema } from "@/lib/goals/rules";
import { isReadOnly, ownedGoal } from "@/lib/goals/service";
import { checkSlotTargets } from "@/lib/goals/slots";
import { goalNotCustom, goalNotFound, goalReadOnly, guard, invalidInput, readJson, serverError, slotRefusal } from "@/lib/goals/http";

type Params = { params: Promise<{ id: string; slotId: string }> };

async function ownedSlot(goalId: string, slotId: string) {
  return prisma.goalSlot.findFirst({ where: { id: slotId, goalId }, select: { id: true } });
}

/** Nom, maillot visé ou placé, position d'une case libre. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id, slotId } = await params;
    const goal = await ownedGoal(id, g.user.id);
    if (!goal) return goalNotFound();
    if (goal.kind !== "CUSTOM") return goalNotCustom();
    if (!(await ownedSlot(id, slotId))) return goalNotFound();
    const parsed = patchSlotSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidInput();
    if (await isReadOnly(goal, g.user.id)) return goalReadOnly();

    const result = await prisma.$transaction(async (tx) => {
      const refusal = await checkSlotTargets(tx, {
        userId: g.user.id,
        goalId: id,
        slotId,
        jerseyId: parsed.data.jerseyId,
        userJerseyId: parsed.data.userJerseyId,
      });
      if (refusal) return { ok: false as const, refusal };
      const slot = await tx.goalSlot.update({
        where: { id: slotId },
        data: parsed.data,
        select: { id: true, label: true, position: true, jerseyId: true, userJerseyId: true },
      });
      return { ok: true as const, slot };
    });
    if (!result.ok) return slotRefusal(result.refusal);
    return NextResponse.json({ slot: result.slot });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const { id, slotId } = await params;
    const goal = await ownedGoal(id, g.user.id);
    if (!goal) return goalNotFound();
    if (goal.kind !== "CUSTOM") return goalNotCustom();
    if (!(await ownedSlot(id, slotId))) return goalNotFound();
    if (await isReadOnly(goal, g.user.id)) return goalReadOnly();
    await prisma.goalSlot.delete({ where: { id: slotId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
