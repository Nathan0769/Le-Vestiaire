import type { Metadata } from "next";
import { localizedPath } from "@/lib/site-url";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { PublicGoalsScreen } from "@/components/goals/public-goals-screen";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; username: string; goalId?: string }>;
}

// Jamais le titre d'un objectif ni le nom d'une case dans les métadonnées ; pages non indexées.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username.toLowerCase()} | Le Vestiaire`, robots: { index: false, follow: true } };
}

export default async function PublicGoalsPage({ params }: PageProps) {
  const { locale, username: raw, goalId } = await params;
  const username = raw.toLowerCase();
  const user = await prisma.user.findUnique({ where: { username }, select: { id: true, leaderboardAnonymous: true } });
  if (!user) notFound();
  if (user.leaderboardAnonymous) redirect(localizedPath(locale, `/users/${user.id}/goals${goalId ? `/${goalId}` : ""}`));
  return <PublicGoalsScreen userId={user.id} basePath={localizedPath(locale, `/u/${username}`)} goalId={goalId} />;
}
