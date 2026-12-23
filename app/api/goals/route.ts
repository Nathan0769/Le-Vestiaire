import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isSupporter } from "@/lib/subscription";
import { getRequestLocale } from "@/lib/request-locale";
import { createGoalSchema } from "@/lib/goals/rules";
import { canCreateGoal } from "@/lib/goals/limits";
import { incrGoalCreated, incrSupporterOffer, requestPlatform } from "@/lib/goals/counters";
import { isUniqueViolation, ownerGoals } from "@/lib/goals/service";
import { guard, invalidInput, readJson, serverError } from "@/lib/goals/http";

/** Mes objectifs et leur progression, calculée à la lecture. */
export async function GET(request: Request) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const goals = await ownerGoals(g.user.id, { locale: getRequestLocale(request), today: new Date() });
    return NextResponse.json({ goals });
  } catch (error) {
    return serverError(error);
  }
}

/** Suivre un objectif prédéfini ou créer un objectif libre. */
export async function POST(request: Request) {
  try {
    const g = await guard();
    if ("response" in g) return g.response;
    const parsed = createGoalSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidInput();
    const input = parsed.data;

    if (input.kind === "CLUB_SINCE_2000") {
      const club = await prisma.club.findUnique({ where: { id: input.clubId }, select: { id: true } });
      if (!club) return NextResponse.json({ error: "Club introuvable", code: "GOAL_CLUB_NOT_FOUND" }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: g.user.id },
        select: { plan: true, goals: { select: { id: true, kind: true, createdAt: true } } },
      });
      const refusal = canCreateGoal(user?.goals ?? [], input.kind, { supporter: isSupporter(user) });
      if (refusal) return { refusal } as const;
      const goal = await tx.goal.create({
        data: {
          userId: g.user.id,
          kind: input.kind,
          clubId: input.kind === "CLUB_SINCE_2000" ? input.clubId : null,
          title: input.kind === "CUSTOM" ? input.title : null,
          isPublic: input.isPublic ?? true,
        },
        select: { id: true },
      });
      return { goal } as const;
    });

    if ("refusal" in result) {
      if (result.refusal === "GOAL_FREE_LIMIT") {
        await incrSupporterOffer(requestPlatform(request));
        return NextResponse.json(
          { error: "Un seul objectif libre sans Supporter", code: "GOAL_FREE_LIMIT" },
          { status: 403 }
        );
      }
      return NextResponse.json({ error: "Limite d'objectifs suivis atteinte", code: "GOAL_LIMIT_REACHED" }, { status: 409 });
    }

    await incrGoalCreated(input.kind);
    return NextResponse.json({ id: result.goal.id }, { status: 201 });
  } catch (error) {
    // Double clic : l'index unique (ou l'index partiel des prédéfinis) refuse le doublon.
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "Objectif déjà suivi", code: "GOAL_ALREADY_FOLLOWED" }, { status: 409 });
    }
    return serverError(error);
  }
}
