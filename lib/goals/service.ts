import { Prisma } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import prisma from "@/lib/prisma";
import { isSupporter } from "@/lib/subscription";
import type { Locale } from "@/i18n/locales";
import { computeGoals, goalInclude, loadDetailJerseys, type ComputedGoal, type GoalRow } from "@/lib/goals/load";
import { readOnlyGoalIds } from "@/lib/goals/limits";
import { serializeGoal, type GoalCardDTO, type GoalDetailDTO, type SerializeContext, type TitleKind } from "@/lib/goals/serialize";
import { goalAccess } from "@/lib/goals/visibility";
import type { CatalogData } from "@/lib/goals/catalog-availability";

async function titles(locale: Locale): Promise<SerializeContext["title"]> {
  const t = await getTranslations({ locale, namespace: "Goals.titles" });
  return (kind: TitleKind, values?: { club: string }) => t(kind, values);
}

/** Récemment avancés d'abord, puis les plus anciens suivis : même ordre web et iOS. */
function byRecentProgress(a: GoalCardDTO, b: GoalCardDTO): number {
  const ta = a.lastAdvancedAt?.getTime() ?? -Infinity;
  const tb = b.lastAdvancedAt?.getTime() ?? -Infinity;
  return tb - ta || a.createdAt.getTime() - b.createdAt.getTime();
}

function cards(computed: ComputedGoal[], catalog: CatalogData, title: SerializeContext["title"], readOnly: Set<string>): GoalCardDTO[] {
  return computed.map((c) => serializeGoal(c, { title, catalog, readOnly: readOnly.has(c.goal.id) })).sort(byRecentProgress);
}

/** Objectifs du membre connecté, avec l'état « lecture seule » des objectifs libres en trop. */
export async function ownerGoals(userId: string, { locale, today }: { locale: Locale; today: Date }): Promise<GoalCardDTO[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { plan: true, goals: { include: goalInclude, orderBy: { createdAt: "asc" } } },
  });
  if (!user) return [];
  const readOnly = readOnlyGoalIds(user.goals, { supporter: isSupporter(user) });
  const [{ computed, catalog }, title] = await Promise.all([computeGoals(userId, user.goals, { today }), titles(locale)]);
  return cards(computed, catalog, title, readOnly);
}

/** Objectifs publics d'un membre vus par un autre : jamais un objectif privé, toujours en lecture seule. */
export async function publicGoals(ownerId: string, { locale, today }: { locale: Locale; today: Date }): Promise<GoalCardDTO[]> {
  const goals = await prisma.goal.findMany({ where: { userId: ownerId, isPublic: true }, include: goalInclude, orderBy: { createdAt: "asc" } });
  const all = new Set(goals.map((g) => g.id));
  const [{ computed, catalog }, title] = await Promise.all([computeGoals(ownerId, goals, { today }), titles(locale)]);
  return cards(computed, catalog, title, all);
}

export type DetailResult =
  | { status: "ok"; goal: GoalDetailDTO }
  | { status: "not_found" }
  | { status: "blocked" }
  | { status: "private" };

/**
 * Détail d'un objectif. Un objectif privé vu par un autre membre répond « introuvable »
 * (jamais un refus qui révélerait qu'il existe), avant même le contrôle de blocage.
 */
export async function goalDetail(goalId: string, viewerId: string | null, { locale, today }: { locale: Locale; today: Date }): Promise<DetailResult> {
  const goal = await prisma.goal.findUnique({
    where: { id: goalId },
    include: { ...goalInclude, user: { select: { id: true, isPrivate: true, plan: true } } },
  });
  if (!goal) return { status: "not_found" };
  const access = await goalAccess(viewerId, goal.user);
  if (access !== "owner" && !goal.isPublic) return { status: "not_found" };
  if (access === "blocked") return { status: "blocked" };
  if (access === "private") return { status: "private" };

  let readOnly = access !== "owner";
  if (access === "owner" && goal.kind === "CUSTOM" && !isSupporter(goal.user)) {
    const mine = await prisma.goal.findMany({ where: { userId: goal.userId, kind: "CUSTOM" }, select: { id: true, kind: true, createdAt: true } });
    readOnly = readOnlyGoalIds(mine, { supporter: false }).has(goal.id);
  }

  const { user: _user, ...row } = goal;
  void _user;
  const [{ computed, catalog }, title] = await Promise.all([computeGoals(goal.userId, [row as GoalRow], { today }), titles(locale)]);
  const extras = await loadDetailJerseys(computed[0]);
  return { status: "ok", goal: serializeGoal(computed[0], { title, catalog, readOnly, ...extras }, { detail: true }) };
}

/** Un objectif du membre, pour une écriture : `null` si absent ou à un autre (la route répond 404). */
export async function ownedGoal(goalId: string, userId: string) {
  const goal = await prisma.goal.findUnique({ where: { id: goalId }, select: { id: true, userId: true, kind: true, createdAt: true } });
  return goal && goal.userId === userId ? goal : null;
}

/** Vrai si cet objectif libre est en trop pour un membre qui n'est plus Supporter. */
export async function isReadOnly(goal: { id: string; kind: string }, userId: string): Promise<boolean> {
  if (goal.kind !== "CUSTOM") return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  if (isSupporter(user)) return false;
  const mine = await prisma.goal.findMany({ where: { userId, kind: "CUSTOM" }, select: { id: true, kind: true, createdAt: true } });
  return readOnlyGoalIds(mine, { supporter: false }).has(goal.id);
}

export const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Le membre a-t-il un objectif visible des autres (onglet « Objectifs » du profil public) ? */
export async function hasVisibleGoals(userId: string): Promise<boolean> {
  return (await prisma.goal.findFirst({ where: { userId, isPublic: true }, select: { id: true } })) !== null;
}
