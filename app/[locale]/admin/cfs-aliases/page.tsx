import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { CfsAliasesManager } from "@/components/admin/cfs-aliases-manager";

export default async function AdminCfsAliasesPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "superadmin") {
    redirect({ href: "/admin", locale: await getLocale() });
  }

  return <CfsAliasesManager />;
}
