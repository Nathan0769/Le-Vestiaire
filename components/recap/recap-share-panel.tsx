"use client";

import { useEffect, useState } from "react";
import { Copy, Download, Loader2, Share } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { fetchRecapImage, useRecap, type RecapRequestError } from "@/hooks/useRecap";
import { toPublicRecap } from "@/lib/recap/public";
import type { RecapResponse, RecapScreen } from "@/types/recap";
import { recapFonts } from "./recap-fonts";
import { GOLD_BUTTON } from "./recap-style";
import { RecapSheet } from "./recap-sheet";

// Piste or et pastille bleu nuit une fois activé, dans les deux thèmes (la pastille lit ces variables).
const GOLD_SWITCH =
  "cursor-pointer data-[state=checked]:bg-[#D9BE96] data-[state=checked]:[--background:#0A1428] data-[state=checked]:[--primary-foreground:#0A1428]";

type Image = { key: string; url: string; file: File } | { key: string; failed: true } | null;

/**
 * Partage d'un écran : deux réglages, image rendue par le serveur, lien public. L'image est relue à
 * chaque réglage et l'ancienne ne peut plus partir. Aucun montant.
 */
export function RecapSharePanel({ response, screen, onClose }: {
  response: RecapResponse & { recap: NonNullable<RecapResponse["recap"]> };
  screen: RecapScreen["type"];
  onClose: () => void;
}) {
  const t = useTranslations("Recap.viewer");
  const locale = useLocale();
  const { saveShare, revokeShare } = useRecap();
  const { recap, share, phase } = response;
  const [showUsername, setShowUsername] = useState(share?.showUsername ?? true);
  const [showPlayer, setShowPlayer] = useState(share?.showPlayer ?? true);
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState<Image>(null);

  const hasPlayer = recap.screens.some((s) => s.type === "player");
  // L'écran du joueur n'existe plus sans lui : la feuille de match le remplace.
  const imageScreen = screen === "player" && !showPlayer ? "final" : screen;
  const key = `${imageScreen}-${showUsername}-${showPlayer}-${attempt}`;
  const ready = image?.key === key && "file" in image ? image : null;
  const hasFailed = image?.key === key && "failed" in image;

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    fetchRecapImage({ screen: imageScreen, showUsername, showPlayer, locale, signal: controller.signal })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setImage({ key, url, file: new File([blob], `le-vestiaire-2026-${imageScreen}.png`, { type: "image/png" }) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setImage({ key, failed: true });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageScreen, showUsername, showPlayer, locale, key]);

  const canShareFile = ready !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [ready.file] });
  const shareFile = async () => {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready.file] });
    } catch (error) {
      // Feuille de partage fermée par le membre : rien à signaler.
      if ((error as Error).name !== "AbortError") toast.error(t("linkError"));
    }
  };
  const copyLink = async () => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.url);
      toast.success(t("linkCopied"));
    } catch {
      toast.error(t("linkError"));
    }
  };
  const isBusy = saveShare.isPending || revokeShare.isPending;
  const onError = (error: RecapRequestError) =>
    toast.error(t(error.code === "RECAP_SHARE_PRIVATE" ? "linkPrivate" : "linkError"));
  const saveLink = () => saveShare.mutate({ showUsername, showPlayer }, { onError });
  const removeLink = () => revokeShare.mutate(undefined, { onError, onSuccess: () => toast.success(t("linkRemoved")) });

  // Même fonction et même composant que la page publique : l'aperçu est exact.
  const page = toPublicRecap(recap, { showUsername, showPlayer }, recap.username);
  const sheet = page.screens.find((s) => s.type === "final");
  const isChanged = share !== null && (share.showUsername !== showUsername || share.showPlayer !== showPlayer);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("shareTitle")}</DialogTitle>
          <DialogDescription className="sr-only">{t("linkExplain")}</DialogDescription>
        </DialogHeader>

        <div className="mx-auto flex aspect-[9/16] h-[min(380px,45dvh)] items-center justify-center overflow-hidden rounded-xl bg-[#0A1428] text-white">
          {ready ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ready.url} alt={t("imageAlt")} className="size-full object-contain" />
          ) : hasFailed ? (
            <div className="space-y-3 p-4 text-center text-sm">
              <p>{t("imageError")}</p>
              <Button variant="secondary" className="cursor-pointer" onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</Button>
            </div>
          ) : (
            <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-hidden />
          )}
        </div>

        <div className="divide-y">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <Label htmlFor="recap-username" className="flex-1 cursor-pointer py-3">{t("showUsername")}</Label>
            <Switch id="recap-username" checked={showUsername} onCheckedChange={setShowUsername} className={GOLD_SWITCH} />
          </div>
          {hasPlayer && (
            <div className="flex min-h-11 items-center justify-between gap-4">
              <Label htmlFor="recap-player" className="flex-1 cursor-pointer py-3">{t("showPlayer")}</Label>
              <Switch id="recap-player" checked={showPlayer} onCheckedChange={setShowPlayer} className={GOLD_SWITCH} />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {canShareFile && (
            <Button className={`h-11 cursor-pointer ${GOLD_BUTTON}`} onClick={() => void shareFile()}><Share aria-hidden />{t("share")}</Button>
          )}
          {ready ? (
            <Button asChild className={`h-11 ${GOLD_BUTTON}`}>
              <a href={ready.url} download={ready.file.name}><Download aria-hidden />{t("download")}</a>
            </Button>
          ) : (
            <Button disabled className={`h-11 ${GOLD_BUTTON}`}><Download aria-hidden />{t("download")}</Button>
          )}
        </div>

        <section className="space-y-3 border-t pt-4">
          <h3 className="font-semibold">{t("linkTitle")}</h3>
          <p className="text-sm text-muted-foreground">{t("linkExplain")}</p>
          {phase === "BEFORE" ? (
            <p className="text-sm text-muted-foreground">{t("linkLater")}</p>
          ) : share ? (
            <>
              <p className="rounded-md bg-muted p-2 text-sm break-all select-all">{share.url}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="h-11 cursor-pointer" onClick={() => void copyLink()}><Copy aria-hidden />{t("copyLink")}</Button>
                {isChanged && <Button className={`h-11 cursor-pointer ${GOLD_BUTTON}`} disabled={isBusy} onClick={saveLink}>{t("updateLink")}</Button>}
                <Button variant="ghost" className="h-11 cursor-pointer text-destructive hover:text-destructive" disabled={isBusy} onClick={removeLink}>{t("removeLink")}</Button>
              </div>
            </>
          ) : (
            <Button variant="outline" className="h-11 cursor-pointer" disabled={isBusy} onClick={saveLink}>{t("createLink")}</Button>
          )}
          <p className="text-sm text-muted-foreground">{t("linkCopies")}</p>
          {sheet && (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer content-center font-medium">{t("linkPreview")}</summary>
              <div className={`${recapFonts} @container rounded-xl bg-[#0A1428] p-5`}>
                <RecapSheet screen={sheet} kind={page.kind} username={page.username} heading="p" />
              </div>
            </details>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
