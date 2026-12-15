"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecap } from "@/hooks/useRecap";
import { Link } from "@/i18n/routing";
import { recapTeaser } from "@/lib/recap/window";
import { GOLD_BUTTON } from "./recap-style";
import { RecapPlayer } from "./recap-player";

/** Page du récap : lecteur, ou l'état qui explique son absence. */
export function RecapView() {
  const t = useTranslations("Recap");
  const { data, error, isPending, refetch, revokeShare } = useRecap();

  if (isPending) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6" role="status" aria-label={t("teaser.title")}>
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    );
  }
  if (data?.recap) return <RecapPlayer response={{ ...data, recap: data.recap }} />;

  const collection = <Button asChild variant="outline" className="h-11"><Link href="/collection">{t("page.back")}</Link></Button>;
  const add = <Button asChild className={`h-11 ${GOLD_BUTTON}`}><Link href="/jerseys">{t("teaser.cta")}</Link></Button>;

  if (!data) {
    const isNotReady = error?.code === "RECAP_NOT_READY";
    return (
      <Message title={t(isNotReady ? "page.notReady" : "page.error")} text={isNotReady ? t("page.notReadyText") : undefined}>
        <Button className={`h-11 cursor-pointer ${GOLD_BUTTON}`} onClick={() => void refetch()}>{t("viewer.retry")}</Button>
        {collection}
      </Message>
    );
  }
  if (data.phase === "CLOSED") {
    return (
      <Message title={t("page.closed")} text={t("page.closedText")}>
        {collection}
        {/* Le lien public reste en ligne après la fermeture : il doit pouvoir être retiré. */}
        {data.share && (
          <Button
            variant="ghost"
            className="h-11 cursor-pointer text-destructive hover:text-destructive"
            disabled={revokeShare.isPending}
            onClick={() =>
              revokeShare.mutate(undefined, {
                onSuccess: () => toast.success(t("viewer.linkRemoved")),
                onError: () => toast.error(t("viewer.linkError")),
              })
            }
          >
            {t("viewer.removeLink")}
          </Button>
        )}
      </Message>
    );
  }
  if (data.phase === "BEFORE") {
    const teaser = recapTeaser() ?? "wait";
    return <Message title={t("teaser.title")} text={t(`teaser.${teaser}`)}>{teaser === "add" ? add : collection}</Message>;
  }
  return <Message title={t("screens.intro.locker")} text={t("page.empty")}>{add}</Message>;
}

function Message({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold text-balance">{title}</h1>
      {text && <p className="text-muted-foreground">{text}</p>}
      <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
