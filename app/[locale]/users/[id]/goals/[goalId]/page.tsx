import type { Metadata } from "next";
import { localizedPath } from "@/lib/site-url";
import { notFound, permanentRedirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { PublicGoalsScreen } from "@/components/goals/public-goals-screen";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; id: string; goalId?: string }>;
}

export const metadata: Metadata = { robots: { index: false, follow: true } };

/** Profil anonyme : même écran, adressé par id (comme les autres onglets). */
export default async function LegacyGoalsPage({ params }: PageProps) {
  const { locale, id, goalId } = await params;
  const user = await prisma.user.findUnique({ where: { id }, select: { username: true, leaderboardAnonymous: true } });
  if (!user?.username) notFound();
  if (!user.leaderboardAnonymous) permanentRedirect(localizedPath(locale, `/u/${user.username}/goals${goalId ? `/${goalId}` : ""}`));
  return <PublicGoalsScreen userId={id} basePath={localizedPath(locale, `/users/${id}`)} goalId={goalId} />;
}
