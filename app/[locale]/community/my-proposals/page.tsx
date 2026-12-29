import { Link, redirect } from "@/i18n/routing";
import { pageAlternates } from "@/lib/site-url";

export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/get-current-user";
import { MyProposalsList } from "@/components/proposals/my-proposals-list";
import { Button } from "@/components/ui/button";
import { Plus, Clock } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Proposals.User" });

  return {
    title: t("myProposalsTitle"),
    description: t("myProposalsDescription"),
    alternates: pageAlternates(locale, "/community/my-proposals"),
  };
}

export default async function MyProposalsPage() {
  const user = await getCurrentUser();
  const t = await getTranslations("Proposals.User");

  if (!user) {
    redirect({ href: "/auth/login", locale: await getLocale() });
  }

  const isContributor = user.role && ["contributor", "admin", "superadmin"].includes(user.role);

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Clock className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-semibold">{t("myProposalsHeading")}</h1>
        </div>

        {isContributor && (
          <Link href="/community/propose-jersey">
            <Button className="cursor-pointer">
              <Plus className="w-4 h-4 mr-2" />
              {t("newProposal")}
            </Button>
          </Link>
        )}
      </div>

      <MyProposalsList />
    </div>
  );
}
