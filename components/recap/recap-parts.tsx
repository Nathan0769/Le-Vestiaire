"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { scarfColors } from "@/lib/recap/color";
import type { ScreenMinute } from "@/lib/recap/minutes";
import { captionParts } from "@/lib/recap/numbers";
import { BOARD, POSITIONS, positionSpot, type Point } from "@/lib/recap/positions";
import type { RecapJersey } from "@/lib/recap/types";
import { cn } from "@/lib/utils";
import type { RecapProfileKey } from "@/types/recap";
import { NUMBER_FONT, TITLE_FONT } from "./recap-fonts";

// Objets de la direction « Jour de match » (spec §17), les mêmes que l'app (RecapParts.swift) et que les
// images (lib/recap/images/match-parts.tsx). Aplats seulement. Textes à 15 px au moins.

export const NIGHT = "#0A1428";
export const WINE = "#5C1A2B";
export const GOLD = "#D9BE96";
const MUTED = "#A9B3C7";
const CHALK = "#FFFFFF33";
const CHALK2 = "#FFFFFF66";

/** Élément de la réponse : 350 ms, décalé de 60 ms par rang. « Réduire les animations » : immédiat. */
export function Reveal({ revealed, rank, className, style, children }: {
  revealed: boolean; rank: number; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  return (
    <div
      aria-hidden={!revealed}
      className={cn(
        "transition-[opacity,transform] duration-350 ease-out motion-reduce:translate-y-0 motion-reduce:transition-none",
        revealed ? "translate-y-0 opacity-100" : "translate-y-7 opacity-0",
        className
      )}
      style={{ transitionDelay: revealed ? `${rank * 60}ms` : "0ms", ...style }}
    >
      {children}
    </div>
  );
}

/** Texte réduit plutôt que coupé : mesuré dans la page, une fois les polices chargées. */
export function Fit({ size, lines = 1, min = 0.4, className, style, children }: {
  size: string; lines?: number; min?: number; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      for (let scale = 1; scale >= min; scale -= 0.04) {
        el.style.fontSize = `calc(${size} * ${scale.toFixed(2)})`;
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || Infinity;
        if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= lineHeight * (lines + 0.5)) return;
      }
    };
    fit();
    // `fonts.ready` peut être déjà tenu alors que la police de ce texte n'a pas commencé à charger.
    document.fonts?.addEventListener("loadingdone", fit);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    if (el.parentElement) observer?.observe(el.parentElement);
    return () => {
      document.fonts?.removeEventListener("loadingdone", fit);
      observer?.disconnect();
    };
  }, [size, lines, min, children]);
  return (
    // Sans transition : « réduire les animations » en met une de 0,01 ms partout (globals.css), et la
    // taille lue juste après l'écriture serait encore l'ancienne.
    <span ref={ref} className={cn("block max-w-full leading-[1.15] transition-none!", lines === 1 && "whitespace-nowrap", className)} style={{ fontSize: size, ...style }}>
      {children}
    </span>
  );
}

export function Word({ className, ...props }: Parameters<typeof Fit>[0]) {
  return <Fit {...props} className={cn(TITLE_FONT, className)} />;
}

const SEASON = /(\d{4}-\d{2,4})/;

/** Légende : chaque nombre en or, dans la police des chiffres. Une saison ne se coupe pas. */
export function Caption({ text, keep, className }: { text: string; keep?: string[]; className?: string }) {
  return (
    <p className={cn("text-[clamp(19px,3.5cqh,22px)] leading-[1.25] font-bold text-white", className)}>
      {captionParts(text, keep).map((part, i) =>
        part.number ? (
          <span key={i} className={cn(NUMBER_FONT, "whitespace-nowrap text-[#D9BE96]")}>{part.text}</span>
        ) : (
          part.text.split(SEASON).map((piece, j) => (j % 2 ? <span key={`${i}-${j}`} className="whitespace-nowrap">{piece}</span> : piece))
        )
      )}
    </p>
  );
}

const clockText = (m: ScreenMinute) => (m.added > 0 ? `${m.minute}'+${m.added}` : `${m.minute}'`);

/** Chrono : défile depuis la minute de l'écran précédent. Seule la valeur finale est lue. */
export function ClockPill({ minute, previous, label, animated }: {
  minute: ScreenMinute; previous: number; label?: string; animated: boolean;
}) {
  const [shown, setShown] = useState<number | null>(animated ? previous : null);
  useEffect(() => {
    if (!animated) return;
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / 400);
      setShown(progress < 1 ? Math.round(previous + (minute.minute - previous) * (1 - (1 - progress) ** 2)) : null);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [animated, minute.minute, previous]);
  const suffix = label ? ` · ${label}` : "";
  return (
    <p className="w-fit max-w-full rounded-full bg-[#D9BE96] px-3 py-1 text-[15px] leading-5 font-bold tracking-[1.6px] text-[#0A1428] uppercase">
      <span className="sr-only">{clockText(minute) + suffix}</span>
      <span aria-hidden className="tabular-nums">{(shown === null ? clockText(minute) : `${shown}'`) + suffix}</span>
    </p>
  );
}

/** Maillot détouré, ou rien : jamais de cadre blanc, jamais la photo du catalogue. */
export function Cutout({ jersey, className, style }: { jersey: RecapJersey; className?: string; style?: CSSProperties }) {
  const [isBroken, setIsBroken] = useState(false);
  if (!jersey.cutoutUrl || isBroken) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={jersey.cutoutUrl} alt="" draggable={false} onError={() => setIsBroken(true)} className={cn("object-contain", className)} style={style} />
  );
}

export function ChalkRing({ className }: { className?: string }) {
  return <div aria-hidden className={cn("pointer-events-none aspect-square rounded-full border-2 border-white/20", className)} />;
}

/** Billet d'entrée (intro). */
export function Ticket({ stand, seat, entry, date }: { stand: string; seat: string; entry: string; date: string }) {
  return (
    <div className="flex -rotate-4 rounded-[10px] bg-[#D9BE96] text-[#0A1428]">
      <div className="min-w-0 flex-1 px-3.5 py-3">
        <p className="text-[15px] leading-[1.2] font-bold uppercase">{stand}</p>
        <Word size="26px" lines={2} className="mt-1">{seat}</Word>
      </div>
      <div className="flex w-24 shrink-0 flex-col items-center justify-center border-l-[3px] border-dashed border-[#0A1428] px-1.5">
        <Fit size="15px" min={0.7} className="font-bold uppercase">{entry}</Fit>
        <span className={cn(TITLE_FONT, "text-[28px] leading-[1.15]")}>{date}</span>
      </div>
    </div>
  );
}

/** Tableau d'affichage (nombre). */
export function Scoreboard({ label, value }: { label: string; value: string }) {
  return (
    <div className="w-full rounded-[14px] border-[3.5px] border-[#D9BE96] bg-[#0A1428] px-5 pt-3.5 pb-2 text-center">
      <div aria-hidden className="flex justify-between px-1">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="size-[9px] rounded-full bg-[#D9BE96]/55" />
        ))}
      </div>
      <p className="mt-2.5 text-[15px] leading-tight font-bold tracking-[1px] text-[#A9B3C7] uppercase">{label}</p>
      <Word size="clamp(64px, 14cqh, 96px)" className="text-[#D9BE96]">{value}</Word>
    </div>
  );
}

/** Écharpe aux couleurs du club, en travers de l'écran. Elle entre par le côté. */
export function Scarf({ name, color, revealed }: { name: string; color: string; revealed: boolean }) {
  const { body, text, band } = scarfColors(color);
  return (
    <div
      aria-hidden={!revealed}
      className={cn(
        "relative -mx-[35%] flex h-[clamp(96px,17cqh,130px)] items-center justify-center transition-[transform,opacity] duration-500 ease-[cubic-bezier(.3,1.35,.5,1)] motion-reduce:transition-none",
        revealed ? "translate-x-0 -rotate-9 opacity-100" : "-translate-x-full -rotate-3 opacity-0 motion-reduce:translate-x-0 motion-reduce:-rotate-9"
      )}
      style={{ backgroundColor: body }}
    >
      {band && <div aria-hidden className="absolute inset-x-0 inset-y-[18px]" style={{ backgroundColor: band }} />}
      {["top-0", "bottom-0"].map((side) => (
        <div key={side} aria-hidden className={cn("absolute inset-x-0 h-[7px] bg-white", side)} />
      ))}
      {["top-[11px]", "bottom-[11px]"].map((side) => (
        <div key={side} aria-hidden className={cn("absolute inset-x-0 h-1.5 bg-[#5C1A2B]", side)} />
      ))}
      <Word size="40px" className="relative w-[53%] text-center tracking-[2px]" style={{ color: text }}>{name}</Word>
    </div>
  );
}

/** Carte de collection (pépite), sans montant. */
export function CollectorCard({ jersey, word, best, type }: { jersey: RecapJersey; word: string; best: string; type: string }) {
  return (
    <div className="mx-auto flex h-full w-[min(300px,78%)] -rotate-4 flex-col overflow-hidden rounded-[18px] border-[4.5px] border-[#D9BE96] bg-[#5C1A2B]">
      <div className="flex items-start justify-between px-4 pt-3">
        <span className={cn(TITLE_FONT, "text-[28px] leading-none text-[#D9BE96]")}>Nº 01</span>
        <span className="rounded-full bg-[#D9BE96] px-2.5 py-0.5 text-[15px] font-bold tracking-[2px] text-[#0A1428] uppercase">{word}</span>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-7 py-2">
        <Cutout jersey={jersey} className="max-h-full max-w-full" />
      </div>
      <div className="border-t-[2.5px] border-[#D9BE96] bg-[#0A1428] px-4 py-3">
        <Word size="28px" min={0.5} className="text-white">{`${jersey.clubName} ${jersey.season}`}</Word>
        <p className="text-[15px] leading-tight text-[#D9BE96]">{type ? `${type} · ${best}` : best}</p>
      </div>
    </div>
  );
}

/** Tampon « Officiel » (envie). */
export function Stamp({ text }: { text: string }) {
  return (
    <div className="min-w-0 rotate-8 rounded-[10px] border-4 border-[#D9BE96] px-2.5 py-1">
      <Word size="34px" className="tracking-[0.08em] text-[#D9BE96]">{text}</Word>
    </div>
  );
}

/** Dos floqué (joueur). */
export function FlockedBack({ name, big }: { name: string; big: string }) {
  return (
    <div role="img" aria-label={`${name} ${big}`} className="@container relative mx-auto aspect-[100/112] h-full max-h-[378px] max-w-full">
      <svg aria-hidden viewBox="0 0 100 112" className="absolute inset-0 size-full">
        <g fill={NIGHT}>
          <rect x={-3} y={7} width={34} height={41} rx={3} transform="rotate(28 14 27.5)" />
          <rect x={69} y={7} width={34} height={41} rx={3} transform="rotate(-28 86 27.5)" />
          <path d="M13 4h74a3 3 0 0 1 3 3v99a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V7a3 3 0 0 1 3-3z" />
        </g>
        <path d="M33 4h34a17 8 0 0 1-34 0z" fill={WINE} stroke={GOLD} strokeWidth={1.2} />
      </svg>
      <div aria-hidden className="absolute inset-x-[15%] top-[17%] text-center">
        <Word size="13cqw" className="text-white">{name}</Word>
        <Word size="50cqw" min={0.3} className="text-[#D9BE96]">{big}</Word>
      </div>
    </div>
  );
}

const px = (v: number) => 4 + v * 0.92;

/** Tableau tactique en 4-2-3-1 : le maillot du membre au poste de son profil. Sans détourage, un pion or. */
export function TacticsBoard({ profile, jersey, label, bench }: {
  profile: RecapProfileKey; jersey: RecapJersey | undefined; label: string; bench: string;
}) {
  const p = POSITIONS[profile];
  const spot = positionSpot(profile);
  const [shirtX, shirtY] = p.ghosts ? BOARD.base.m1 : spot.point;
  const sx = px(shirtX);
  const sy = spot.bench ? 71 : px(shirtY);
  const at = (name: string): Point => (name === "add" ? (p.add ?? BOARD.base.m1) : BOARD.base[name as keyof typeof BOARD.base]);
  const dashes: [Point, Point][] = [
    ...(p.run ?? []).slice(1).map((end, i): [Point, Point] => [(p.run ?? [])[i], end]),
    ...(p.pass ?? []).map(([a, b]): [Point, Point] => [at(a), at(b)]),
  ];
  const hasShirt = Boolean(jersey?.cutoutUrl);
  const side = spot.bench ? 14 : 24;
  const labelY = spot.bench ? 80 : sy + (p.labelAbove || sy > 50 ? -14 : 15);
  const labelX = p.ghosts || spot.bench ? 50 : Math.min(Math.max(sx, 37), 63);
  const percentY = (y: number) => `${(y / 84) * 100}%`;
  return (
    <div role="img" aria-label={label} className="relative mx-auto aspect-[100/84] w-[min(100%,calc(80cqh-230px))] overflow-hidden rounded-xl bg-[#0A1428]">
      <svg aria-hidden viewBox="0 0 100 84" className="absolute inset-0 size-full" fill="none" strokeWidth={0.45}>
        <g stroke={CHALK}>
          <rect x={4} y={4} width={92} height={58.9} />
          <path d={`M${px(50)} 4V62.9`} />
          <circle cx={px(50)} cy={px(32)} r={8} />
          <rect x={4} y={px(14)} width={13} height={33} />
          <rect x={px(100) - 13} y={px(14)} width={13} height={33} />
          <rect x={4} y={66} width={92} height={10} rx={1.5} strokeDasharray="1.4 1" />
        </g>
        {p.tunnel && <path d={`M${px(50) - 5} 62.9v3.4h10v-3.4`} stroke={GOLD} />}
        {dashes.map(([a, b], i) => (
          <path key={i} d={`M${px(a[0])} ${px(a[1])}L${px(b[0])} ${px(b[1])}`} stroke={GOLD} strokeWidth={0.5} strokeDasharray="1.6 1.2" />
        ))}
        {(Object.entries(BOARD.base) as [keyof typeof BOARD.base, Point][])
          .filter(([name]) => name !== p.at && !p.ghosts?.includes(name))
          .map(([name, [x, y]]) => <circle key={name} cx={px(x)} cy={px(y)} r={1.8} fill={CHALK2} />)}
        {p.wall?.map(([x, y]) => <rect key={y} x={px(x) - 0.7} y={px(y) - 2.2} width={1.4} height={4.4} rx={0.7} fill="#FFFFFF" />)}
        {p.ghosts?.map((name) => (
          <circle key={name} cx={px(BOARD.base[name][0])} cy={px(BOARD.base[name][1])} r={4} stroke={GOLD} strokeWidth={0.6} />
        ))}
        {!p.ghosts && <circle cx={sx} cy={sy} r={7} fill={`${GOLD}40`} />}
        {!p.ghosts && !hasShirt && <circle cx={sx} cy={sy} r={3.5} fill={GOLD} />}
      </svg>
      {jersey && (
        <Cutout
          jersey={jersey}
          className="absolute -translate-x-1/2 -translate-y-1/2 -rotate-6"
          style={{ left: `${sx}%`, top: percentY(sy), width: `${side}%`, height: percentY(side) }}
        />
      )}
      {p.armband && (
        <svg aria-hidden viewBox="0 0 100 84" className="absolute inset-0 size-full">
          <circle cx={sx + 8.5} cy={sy - 8.5} r={2.5} fill={NIGHT} stroke={GOLD} strokeWidth={0.4} />
          <text x={sx + 8.5} y={sy - 7.4} textAnchor="middle" fontSize={3} fontWeight={700} fill={GOLD}>C</text>
        </svg>
      )}
      <div aria-hidden className="absolute w-[70%] -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${labelX}%`, top: percentY(labelY) }}>
        <Fit size="15px" min={0.7} className="font-bold tracking-[0.6px] text-[#D9BE96] uppercase">{label}</Fit>
      </div>
      {!spot.bench && (
        <div aria-hidden className="absolute inset-x-[5%] -translate-y-1/2 text-center" style={{ top: percentY(80) }}>
          <Fit size="15px" min={0.7} className="font-bold uppercase" style={{ color: MUTED }}>{bench}</Fit>
        </div>
      )}
    </div>
  );
}
