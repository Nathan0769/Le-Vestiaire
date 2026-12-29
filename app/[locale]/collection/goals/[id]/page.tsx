import { redirect } from "@/i18n/routing";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import { getTranslations, getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { MyGoalDetail } from "@/components/goals/my-goal-detail";

export const dynamic = "force-dynamic";

// Jamais le nom d'un objectif libre ni de ses cases dans les métadonnées.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Goals.page");
  return { title: `${t("title")} | Le Vestiaire`, robots: { index: false, follow: false } };
}

export default async function MyGoalPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/collection", locale: await getLocale() });
  const { id } = await params;
  // Page de gestion : seulement ses propres objectifs (ceux des autres se voient sur leur profil).
  const goal = await prisma.goal.findUnique({ where: { id }, select: { userId: true } });
  if (!goal || goal.userId !== user.id) notFound();
  return <MyGoalDetail id={id} />;
}
