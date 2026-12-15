"use client";

import { useLocale, useTranslations } from "next-intl";
import { jerseyLabel, sheetRows, type FinalScreen, type Translate } from "@/lib/recap/sheet";
import { RECAP_YEAR } from "@/lib/recap/window";
import { cn } from "@/lib/utils";
import type { RecapKind } from "@/types/recap";
import { TITLE_FONT } from "./recap-fonts";
import { Cutout, Fit } from "./recap-parts";

/**
 * Feuille de match, à la première personne : dernier écran du récap, page du lien partagé et aperçu
 * de cette page. Podium sans montant, jamais l'envie. Elle n'affiche que ce qu'elle reçoit : les
 * données masquées sont retirées avant.
 */
export function RecapSheet({ screen, kind, username, heading: Heading = "h1" }: {
  screen: FinalScreen; kind: RecapKind; username: string | null; heading?: "h1" | "p";
}) {
  const t = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const gems = screen.single ? [screen.single.jersey] : screen.gems;
  // 2e, 1re (au centre, plus grande), 3e.
  const podium = gems.length === 3 ? [gems[1], gems[0], gems[2]] : gems.length === 2 ? [gems[1], gems[0]] : gems;
  return (
    <div className="space-y-4 text-white">
      <p className="text-[15px] font-bold tracking-[2.4px] text-[#D9BE96] uppercase">{`90' · ${t("Recap.match.final.sheet")}`}</p>
      <div>
        <Heading className={cn(TITLE_FONT, "text-[clamp(34px,11cqw,46px)] leading-[1.15]")}>
          {kind === "LOCKER" ? t("Recap.screens.intro.locker") : <>{t("Recap.screens.intro.season")} <span className="text-[#D9BE96]">{RECAP_YEAR}</span></>}
        </Heading>
        {username && <p className="text-[17px] break-all text-[#D9BE96]">@{username}</p>}
      </div>
      {podium.length > 0 && (
        <ul aria-label={t("Recap.final.podium")} className="flex items-end justify-center gap-1.5">
          {podium.map((jersey) => {
            const rank = gems.indexOf(jersey) + 1;
            return (
              <li key={jersey.jerseyId} className={cn("flex min-w-0 flex-col items-center", rank === 1 ? "w-[38%]" : "w-[29%]")}>
                <Cutout jersey={jersey} className={cn("w-full", rank === 1 ? "h-[clamp(90px,15cqh,130px)]" : "h-[clamp(70px,11cqh,96px)]")} />
                <span className="sr-only">{`${rank}. ${jerseyLabel(t, jersey)}`}</span>
                <span
                  aria-hidden
                  className={cn(
                    "flex w-full items-center justify-center border-2 border-b-0 border-white/40 px-1 text-center text-[15px] leading-tight font-bold",
                    rank === 1 ? "min-h-9 text-[#D9BE96]" : "min-h-7"
                  )}
                >
                  {screen.single ? t("Recap.final.firstPiece") : <Fit size="15px" min={0.8}>{`${rank}. ${jersey.season}`}</Fit>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <dl className="space-y-2">
        {sheetRows({ screen, kind, t, locale }).map(({ label, value, detail }) => (
          // Une valeur trop longue passe sous son libellé, jamais coupée ni rapetissée.
          <div key={label} className="flex flex-wrap items-baseline gap-x-2">
            <dt className="text-[15px] text-[#A9B3C7]">{label}</dt>
            <span aria-hidden className="min-w-4 flex-1 border-b-2 border-dashed border-white/20" />
            <dd className={cn(TITLE_FONT, "ml-auto max-w-full text-right text-[22px] leading-[1.2]")}>
              {value}
              {detail && <span className="text-[#D9BE96]">{` · ${detail}`}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
