"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { ArrowLeft, ChevronLeft, ChevronRight, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { screenMinutes } from "@/lib/recap/minutes";
import { cn } from "@/lib/utils";
import type { RecapResponse, RecapScreen } from "@/types/recap";
import { recapFonts } from "./recap-fonts";
import { Reveal } from "./recap-parts";
import { RecapScreenView } from "./recap-screens";
import { RecapSharePanel } from "./recap-share-panel";
import { RecapSheet } from "./recap-sheet";

const SETUP_MS = 800;
const NO_SETUP_MS = 150;
const LONG_PRESS_MS = 350;
const CLOSE_HREF = "/collection";
const WINE_SCREENS: RecapScreen["type"][] = ["count", "profile", "player"];
const ICON_BUTTON =
  "flex size-11 cursor-pointer items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#D9BE96]";

/**
 * Lecteur du récap. Toucher à droite avance, à gauche recule, un appui long met en pause ; flèches et
 * Échap au clavier. Deux temps : l'accroche (0,8 s ou jusqu'au toucher), puis la réponse. Jamais de
 * passage automatique à l'écran suivant.
 */
export function RecapPlayer({ response }: { response: RecapResponse & { recap: NonNullable<RecapResponse["recap"]> } }) {
  const t = useTranslations("Recap.viewer");
  const router = useRouter();
  const reduceMotion = useReducedMotion() ?? false;
  const { recap, isSupporter } = response;
  const { screens } = recap;
  const last = screens.length - 1;
  const minutes = screenMinutes(screens.length);

  const [{ index, from, revealed }, setStep] = useState({ index: 0, from: 0, revealed: false });
  const [sharing, setSharing] = useState<RecapScreen["type"] | null>(null);
  const paused = useRef(false);
  const press = useRef<{ timer: number; isLong: boolean } | null>(null);
  const screen = screens[index];
  const isShown = revealed || reduceMotion;

  const go = (target: number) =>
    setStep((s) => (target === s.index || target < 0 || target > last ? s : { index: target, from: s.index, revealed: false }));
  const forward = () => (isShown ? go(index + 1) : setStep((s) => ({ ...s, revealed: true })));
  const back = () => go(index - 1);

  // Accroche, puis réponse. Un appui long suspend l'attente.
  useEffect(() => {
    const wait = screens[index].type === "intro" || index === last ? NO_SETUP_MS : SETUP_MS;
    let waited = 0;
    const timer = window.setInterval(() => {
      if (!paused.current) waited += 50;
      if (waited < wait) return;
      window.clearInterval(timer);
      setStep((s) => (s.index === index ? { ...s, revealed: true } : s));
    }, 50);
    return () => window.clearInterval(timer);
  }, [index, last, screens]);

  useEffect(() => {
    if (sharing) return;
    const onKey = (event: KeyboardEvent) => {
      // Une fenêtre du site ouverte par-dessus garde ses touches.
      if (event.defaultPrevented || document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (event.key === "ArrowRight") forward();
      else if (event.key === "ArrowLeft") back();
      else if (event.key === "Escape") router.push(CLOSE_HREF);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // La page derrière le lecteur ne défile pas.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    paused.current = false;
  };
  const zone = (label: string, action: () => void, className: string) => (
    <button
      type="button"
      aria-label={label}
      className={cn("absolute top-[60px] bottom-0 z-10 cursor-pointer touch-manipulation select-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#D9BE96]", className)}
      onPointerDown={() => {
        const current = { isLong: false, timer: 0 };
        current.timer = window.setTimeout(() => {
          current.isLong = true;
          paused.current = true;
        }, LONG_PRESS_MS);
        press.current = current;
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      onPointerLeave={endPress}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        const wasLong = press.current?.isLong;
        press.current = null;
        if (!wasLong) action();
      }}
    />
  );
  const arrow = (label: string, action: () => void, isOff: boolean, Icon: typeof ChevronLeft) => (
    <button type="button" aria-label={label} disabled={isOff} onClick={action} className={cn(ICON_BUTTON, "hidden border border-white/30 disabled:invisible sm:flex")}>
      <Icon className="size-6" aria-hidden />
    </button>
  );

  return (
    // Sous les fenêtres du site (z-50), au-dessus de son en-tête (z-40).
    <section aria-label={t("progress", { index: index + 1, total: screens.length })} className={cn(recapFonts, "fixed inset-0 z-45 flex items-center justify-center gap-6 bg-[#060C18] text-white")}>
      {arrow(t("previous"), back, index === 0, ChevronLeft)}
      <div
        className={cn(
          "relative h-dvh w-full max-w-[430px] overflow-hidden [container-type:size] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-3xl",
          WINE_SCREENS.includes(screen.type) ? "bg-[#5C1A2B]" : "bg-[#0A1428]"
        )}
      >
        <p className="sr-only" aria-live="polite">{t("progress", { index: index + 1, total: screens.length })}</p>
        <div className="absolute inset-x-0 top-0 z-20 space-y-1 px-3 pt-2">
          <div aria-hidden className="flex gap-1">
            {screens.map((s, i) => (
              <span key={s.type} className={cn("h-[3px] flex-1 rounded-full", i <= index ? "bg-[#D9BE96]" : "bg-white/25")} />
            ))}
          </div>
          <div className="flex items-center">
            <Link href={CLOSE_HREF} aria-label={t("close")} className={ICON_BUTTON}><X className="size-5" aria-hidden /></Link>
            {index === last && last > 0 && (
              <button type="button" aria-label={t("previous")} onClick={back} className={cn(ICON_BUTTON, "sm:hidden")}><ArrowLeft className="size-5" aria-hidden /></button>
            )}
            {index !== last && (
              <>
                <button type="button" aria-label={t("share")} onClick={() => setSharing(screen.type)} className={cn(ICON_BUTTON, "ml-auto")}>
                  <Share className="size-5" aria-hidden />
                </button>
                <button type="button" onClick={() => go(last)} className={cn(ICON_BUTTON, "w-auto px-3 text-base font-bold")}>{t("skip")}</button>
              </>
            )}
          </div>
        </div>

        <div key={index} className="animate-in fade-in h-full duration-250 motion-reduce:animate-none">
          {screen.type === "final" ? (
            <div className="h-full space-y-4 overflow-y-auto px-6 pt-[76px] pb-7">
              <Reveal revealed={isShown} rank={0}><RecapSheet screen={screen} kind={recap.kind} username={recap.username} /></Reveal>
              <Reveal revealed={isShown} rank={1} className="space-y-1 border-t-2 border-dashed border-white/40 pt-4">
                <button
                  type="button"
                  onClick={() => setSharing("final")}
                  className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#D9BE96] text-[17px] font-bold text-[#0A1428] transition-colors hover:bg-[#E6D0AE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9BE96]"
                >
                  <Share className="size-5" aria-hidden />
                  {t("share")}
                </button>
                {!isSupporter && (
                  <Link href="/soutien" className="flex min-h-11 items-center justify-center text-center text-[15px] text-[#A9B3C7] hover:underline">{t("supporter")}</Link>
                )}
              </Reveal>
            </div>
          ) : (
            <RecapScreenView
              screen={screen}
              kind={recap.kind}
              username={recap.username}
              isSingle={screens.some((s) => s.type === "final" && s.single !== null)}
              minute={minutes[index]}
              previousMinute={minutes[from].minute}
              revealed={isShown}
              animated={!reduceMotion}
            />
          )}
        </div>

        {index !== last && (
          <>
            {index > 0 && zone(t("previous"), back, "left-0 w-1/3")}
            {zone(t("next"), forward, cn("right-0", index > 0 ? "w-2/3" : "w-full"))}
          </>
        )}
      </div>
      {arrow(t("next"), forward, index === last, ChevronRight)}
      {sharing && <RecapSharePanel response={response} screen={sharing} onClose={() => setSharing(null)} />}
    </section>
  );
}
