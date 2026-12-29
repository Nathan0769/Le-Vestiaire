import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { CfsPromosManager } from "@/components/admin/cfs-promos-manager";

export default async function AdminCfsPromosPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "superadmin") {
    redirect({ href: "/admin", locale: await getLocale() });
  }

  return <CfsPromosManager />;
}
