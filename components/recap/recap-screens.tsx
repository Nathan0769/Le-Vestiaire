"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { ScreenMinute } from "@/lib/recap/minutes";
import { jerseyLabel, jerseyTypeLabel, type Translate } from "@/lib/recap/sheet";
import { RECAP_OPENS_AT, RECAP_YEAR } from "@/lib/recap/window";
import { cn } from "@/lib/utils";
import type { RecapKind, RecapScreen } from "@/types/recap";
import {
  Caption, ChalkRing, ClockPill, CollectorCard, Cutout, FlockedBack, Reveal, Scarf, Scoreboard, Stamp, TacticsBoard, Ticket, Word,
} from "./recap-parts";

export type PlayedScreen = Exclude<RecapScreen, { type: "final" }>;

interface ScreenProps<S> {
  screen: S;
  kind: RecapKind;
  username: string;
  isSingle: boolean;
  minute: ScreenMinute;
  previousMinute: number;
  /** Deuxième temps : la réponse est affichée. */
  revealed: boolean;
  animated: boolean;
}
type Props<T extends PlayedScreen["type"]> = ScreenProps<Extract<PlayedScreen, { type: T }>>;

const useT = () => useTranslations() as unknown as Translate;

/** Chrono, accroche, puis la réponse. La place libre reste en bas. */
function Layout({ p, label, setup, children }: { p: ScreenProps<unknown>; label?: string; setup?: string; children: ReactNode }) {
  return (
    <div className="relative flex h-full flex-col gap-[clamp(8px,2cqh,18px)] px-6 pt-[76px] pb-7">
      <ClockPill minute={p.minute} previous={p.previousMinute} label={label} animated={p.animated} />
      {setup && <p className="text-[21px] leading-[1.25]">{setup}</p>}
      <div className="flex min-h-0 flex-1 flex-col gap-[clamp(8px,2cqh,18px)]">{children}</div>
    </div>
  );
}

function Intro(p: Props<"intro">) {
  const t = useT();
  const format = useFormatter();
  const date = format.dateTime(RECAP_OPENS_AT, { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" })
    // Toujours deux chiffres : l'espagnol rendrait « 4/1 ».
    .match(/\d+/g)?.map((n) => n.padStart(2, "0")).join(".") ?? "";
  return (
    <>
      <ChalkRing className="absolute top-[72%] left-1/2 w-[125%] -translate-x-1/2 -translate-y-1/2" />
      <Layout p={p} label={t("Recap.match.clock.kickoff")}>
        {p.kind === "SEASON" ? (
          <h1>
            <Word size="58px">{t("Recap.screens.intro.season")}</Word>
            <Word size="clamp(80px,16cqh,110px)" className="text-[#D9BE96]">{RECAP_YEAR}</Word>
          </h1>
        ) : (
          <h1><Word size="76px" lines={2} className="text-[#D9BE96]">{t("Recap.screens.intro.locker")}</Word></h1>
        )}
        <Reveal revealed={p.revealed} rank={0} className="flex min-h-0 flex-1 items-center justify-center">
          <Cutout jersey={p.screen.jersey} className="h-[min(260px,100%)] max-w-[260px] rotate-8" />
        </Reveal>
        <Reveal revealed={p.revealed} rank={1} className="pb-4">
          <Ticket
            stand={p.kind === "SEASON" ? t("Recap.match.ticket.season", { year: String(RECAP_YEAR) }) : t("Recap.match.ticket.locker")}
            seat={t("Recap.match.ticket.seat", { username: p.username })}
            entry={t("Recap.match.ticket.entry")}
            date={date}
          />
        </Reveal>
      </Layout>
    </>
  );
}

function Count(p: Props<"count">) {
  const t = useT();
  const { count, topPercent, jerseys } = p.screen;
  const isLocker = p.kind === "LOCKER";
  const single = p.isSingle && jerseys[0] ? jerseyLabel(t, jerseys[0]) : null;
  const shown = jerseys.filter((j) => j.cutoutUrl).slice(0, p.isSingle ? 1 : 3);
  const caption = single
    ? t("Recap.screens.count.singleCaption", { jersey: single })
    : isLocker
      ? t("Recap.screens.count.lockerCaption", { count })
      : t("Recap.screens.count.caption", { count }) + (topPercent === null ? "" : ` ${t("Recap.screens.count.top", { percent: topPercent })}`);
  return (
    <Layout p={p} setup={p.isSingle ? t("Recap.screens.count.singleSetup") : isLocker ? undefined : t("Recap.screens.count.setup")}>
      <Reveal revealed={p.revealed} rank={0}>
        <Scoreboard label={t(isLocker ? "Recap.final.lockerCountLabel" : "Recap.final.countLabel")} value={String(count)} />
      </Reveal>
      {shown.length > 0 && (
        <Reveal revealed={p.revealed} rank={1} className={cn("flex min-h-0 justify-center gap-1", p.isSingle ? "h-[180px]" : "h-[120px]")}>
          {shown.map((j) => <Cutout key={j.jerseyId} jersey={j} className="h-full min-w-0 flex-1" />)}
        </Reveal>
      )}
      <Reveal revealed={p.revealed} rank={2}><Caption text={caption} keep={single ? [single] : []} /></Reveal>
    </Layout>
  );
}

function Club(p: Props<"club">) {
  const t = useT();
  const { name, color, sharePercent, count, jerseys } = p.screen;
  return (
    <Layout p={p} setup={t("Recap.screens.club.setup")}>
      <div className="py-[clamp(20px,5cqh,44px)]"><Scarf name={name} color={color} revealed={p.revealed} /></div>
      <Reveal revealed={p.revealed} rank={1} className="flex min-h-0 items-start gap-2">
        <Word size="84px" className="shrink-0 text-[#D9BE96]">{t("Recap.screens.club.share", { percent: sharePercent })}</Word>
        <div className="flex h-[clamp(80px,17cqh,130px)] min-w-0 flex-1 justify-end">
          {jerseys.filter((j) => j.cutoutUrl).slice(0, 2).map((j, i) => (
            <Cutout key={j.jerseyId} jersey={j} className={cn("h-full w-1/2 min-w-0", i === 0 ? "-rotate-6" : "-ml-3 rotate-12")} />
          ))}
        </div>
      </Reveal>
      <Reveal revealed={p.revealed} rank={2}><Caption text={t("Recap.screens.club.caption", { count })} /></Reveal>
    </Layout>
  );
}

function Era(p: Props<"era">) {
  const t = useT();
  const { years, oldest, newest } = p.screen;
  const end = (e: typeof oldest, label: string, isLast: boolean) => (
    <div className={cn("flex min-h-0 flex-1 items-center gap-2.5", isLast && "flex-row-reverse")}>
      <Cutout jersey={e.jersey} className={cn("h-[min(120px,90%)] w-[120px] shrink-0", isLast ? "rotate-8" : "-rotate-8")} />
      <div className="min-w-0 flex-1">
        <Word size="44px" className="text-[#D9BE96]">{e.year}</Word>
        <p className="text-[15px] leading-tight font-bold text-[#A9B3C7] uppercase">{label}</p>
      </div>
    </div>
  );
  return (
    <Layout p={p} setup={t("Recap.screens.era.setup")}>
      <Reveal revealed={p.revealed} rank={0} className="relative flex max-h-[440px] min-h-0 flex-1 flex-col border-2 border-white/20 p-3">
        {end(oldest, t("Recap.match.era.oldest"), false)}
        <div className="relative z-10 flex items-center justify-center">
          <div aria-hidden className="absolute -inset-x-3 top-1/2 h-0.5 bg-white/20" />
          <ChalkRing className="absolute w-[90px]" />
          <Word size="62px" className="relative bg-[#0A1428] px-3.5">{t("Recap.screens.era.years", { years })}</Word>
        </div>
        {end(newest, t("Recap.match.era.newest"), true)}
      </Reveal>
      <Reveal revealed={p.revealed} rank={1}><Caption text={t("Recap.screens.era.caption")} /></Reveal>
    </Layout>
  );
}

/** Pas de devinette : elle bloquait la lecture (retour de Nathan sur l'app, 09/12). */
function Gem(p: Props<"gem">) {
  const t = useT();
  const { jersey } = p.screen;
  const label = jerseyLabel(t, jersey);
  return (
    <Layout p={p} setup={t("Recap.screens.gem.setup")}>
      <Reveal revealed={p.revealed} rank={0} className="max-h-[400px] min-h-0 flex-1 py-3">
        <CollectorCard jersey={jersey} word={t("Recap.screens.gem.word")} best={t("Recap.match.gem.best")} type={jerseyTypeLabel(t, jersey.type)} />
      </Reveal>
      <Reveal revealed={p.revealed} rank={1}><Caption text={t("Recap.screens.gem.caption", { jersey: label })} keep={[label]} /></Reveal>
    </Layout>
  );
}

function Profile(p: Props<"profile">) {
  const t = useT();
  const { key, oneIn, jerseys } = p.screen;
  const position = t(`Recap.match.positions.${key}`);
  const phrase = t(`Recap.profiles.${key}.phrase`);
  return (
    <Layout p={p} label={t("Recap.match.clock.position")} setup={t("Recap.screens.profile.setup")}>
      <Reveal revealed={p.revealed} rank={0}>
        <Word size="28px" lines={2}>{t("Recap.match.profile.position", { position })}</Word>
        <Word size="clamp(40px,8cqh,58px)" lines={2} className="text-[#D9BE96]">{t(`Recap.profiles.${key}.name`)}</Word>
      </Reveal>
      <Reveal revealed={p.revealed} rank={1}>
        <TacticsBoard
          profile={key}
          jersey={jerseys.find((j) => j.cutoutUrl)}
          label={t("Recap.match.profile.you", { position })}
          bench={t("Recap.match.profile.bench")}
        />
      </Reveal>
      <Reveal revealed={p.revealed} rank={2}>
        <Caption text={oneIn === null ? phrase : `${phrase} ${t("Recap.screens.profile.oneIn", { n: oneIn })}.`} />
      </Reveal>
    </Layout>
  );
}

function Player(p: Props<"player">) {
  const t = useT();
  const { name, number, count } = p.screen;
  return (
    <Layout p={p} setup={t("Recap.screens.player.setup")}>
      <Reveal revealed={p.revealed} rank={0} className="max-h-[378px] min-h-0 flex-1">
        <FlockedBack name={name} big={number === null ? `×${count}` : String(number)} />
      </Reveal>
      <Reveal revealed={p.revealed} rank={1}><Caption text={t("Recap.screens.player.caption", { count })} /></Reveal>
    </Layout>
  );
}

/** Envie : sans offre, ni prix, ni bouton. */
function Wish(p: Props<"wish">) {
  const t = useT();
  const { jersey } = p.screen;
  const label = jerseyLabel(t, jersey);
  return (
    <Layout p={p} label={t("Recap.match.clock.transfer")} setup={t("Recap.screens.wish.setup")}>
      <Reveal revealed={p.revealed} rank={0}>
        <Word size="34px" className="text-[#A9B3C7]">{t("Recap.match.wish.next")}</Word>
        <div className="flex items-center gap-4">
          <Word size="76px" className="shrink-0">{RECAP_YEAR + 1}</Word>
          <Stamp text={t("Recap.match.wish.stamp")} />
        </div>
      </Reveal>
      <Reveal revealed={p.revealed} rank={1} className="flex max-h-[260px] min-h-0 justify-center empty:hidden">
        <Cutout jersey={jersey} className="h-full max-w-[260px]" />
      </Reveal>
      <Reveal revealed={p.revealed} rank={2}><Caption text={t("Recap.screens.wish.caption", { jersey: label })} keep={[label]} /></Reveal>
    </Layout>
  );
}

export function RecapScreenView({ screen, ...props }: ScreenProps<PlayedScreen>) {
  switch (screen.type) {
    case "intro": return <Intro {...props} screen={screen} />;
    case "count": return <Count {...props} screen={screen} />;
    case "club": return <Club {...props} screen={screen} />;
    case "era": return <Era {...props} screen={screen} />;
    case "gem": return <Gem {...props} screen={screen} />;
    case "profile": return <Profile {...props} screen={screen} />;
    case "player": return <Player {...props} screen={screen} />;
    case "wish": return <Wish {...props} screen={screen} />;
  }
}
