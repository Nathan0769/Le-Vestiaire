import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";
import prisma from "@/lib/prisma";
import { MyGoalsView } from "@/components/goals/my-goals-view";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Goals.page");
  return { title: `${t("title")} | Le Vestiaire`, robots: { index: false, follow: false } };
}

export default async function MyGoalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/collection");
  const me = await prisma.user.findUnique({
    where: { id: user.id },
    select: { favoriteClub: { select: { id: true, name: true, logoUrl: true } } },
  });
  return <MyGoalsView favoriteClub={me?.favoriteClub ?? null} />;
}
