import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { PartnerShopsManager } from "@/components/admin/partner-shops-manager";

export default async function AdminPartnerShopsPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "superadmin") {
    redirect({ href: "/admin", locale: await getLocale() });
  }

  return <PartnerShopsManager />;
}
