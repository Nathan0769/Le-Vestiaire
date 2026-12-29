import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import { RecapRunPanel, type RecapTotals } from "@/components/admin/recap/recap-run-panel";
import { getCurrentUser } from "@/lib/get-current-user";
import { readCampaignStatus } from "@/lib/recap/messages-cron";
import { getYearRecapState } from "@/lib/recap/run";

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

export default async function AdminRecapPage() {
  const user = await getCurrentUser();
  if (user?.role !== "superadmin") redirect({ href: "/admin", locale: await getLocale() });

  const [{ run, pricesAt, commit, saved }, messages] = await Promise.all([getYearRecapState(), readCampaignStatus()]);
  return (
    <RecapRunPanel
      commit={commit}
      pricesAt={iso(pricesAt)}
      messages={messages}
      disabled={run?.disabled ?? false}
      approvedAt={iso(run?.approvedAt)}
      rehearsedAt={iso(run?.rehearsedAt)}
      rehearsalCommit={run?.rehearsalCommit ?? null}
      rehearsal={(run?.rehearsal ?? null) as RecapTotals | null}
      status={run?.status ?? null}
      startedAt={iso(run?.startedAt)}
      finishedAt={iso(run?.finishedAt)}
      result={(run?.result ?? null) as RecapTotals | null}
      saved={saved}
    />
  );
}
