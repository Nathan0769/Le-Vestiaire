import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/get-current-user";

import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paramètres - Le Vestiaire Foot",
  description: "Gérez les paramètres de votre compte Le Vestiaire Foot.",
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect({ href: "/auth/login", locale: await getLocale() });
  }

  return <SettingsClient />;
}
