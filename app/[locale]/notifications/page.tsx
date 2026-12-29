import { redirect } from "@/i18n/routing";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";

import { NotificationsClient } from "@/components/notifications/notifications-client";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Notifications" });
  return {
    title: t("metadataTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/auth/login", locale: await getLocale() });
  return <NotificationsClient />;
}
