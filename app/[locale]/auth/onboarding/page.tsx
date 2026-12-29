import type { Metadata } from "next";
import { redirect } from "@/i18n/routing";

export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/get-current-user";
import prisma from "@/lib/prisma";
import { OnboardingFavoriteClub } from "@/components/auth/onboarding-favorite-club";
import { internalReturnPath } from "@/lib/auth-gate";

export const metadata: Metadata = {
  title: "Bienvenue - Le Vestiaire Foot",
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}

export default async function OnboardingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { returnTo } = await searchParams;
  // Sans langue : redirect et router.push de @/i18n/routing ajoutent celle affichée.
  const safeReturnTo = internalReturnPath(returnTo) ?? "/";

  const user = await getCurrentUser();

  if (!user) {
    redirect({ href: "/auth/login", locale });
  }

  const userProfile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { favoriteClubId: true, username: true },
  });

  if (userProfile?.favoriteClubId) {
    redirect({ href: safeReturnTo, locale });
  }

  return (
    <OnboardingFavoriteClub
      initialUsername={userProfile?.username ?? ""}
      returnTo={safeReturnTo}
    />
  );
}
