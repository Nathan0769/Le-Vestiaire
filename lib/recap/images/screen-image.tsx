import type { ReactNode } from "react";
import type { RecapKind, RecapProfileKey, RecapScreen } from "@/types/recap";
import { scarfColors } from "../color";
import { fitText, fontMetrics, type OgFontKey } from "../text-size";
import type { ScreenMinute } from "../minutes";
import { RECAP_OPENS_AT, RECAP_YEAR } from "../window";
import { BOARD_HEIGHT, ChalkLine, ChalkRect, ChalkRing, Clock, CollectorCard, Dot, FlockedBack, Stamp, TacticsBoard, boardShirtBox, MUTED, NumberCaption, Scarf, Scoreboard, Ticket, clockText, placeCaption, type FittedCaption } from "./match-parts";

// Images 1080 x 1920 des écrans du récap (next/og, Satori : flexbox et position absolue seulement,
// couleurs en hexadécimal, aucun dégradé). D'après les maquettes validées le 30/11/2026.
// Haut (250 px) et bas (340 px) laissés libres pour l'interface d'Instagram : seuls le fond et
// les motifs y passent.

export const IMAGE_WIDTH = 1080;
export const IMAGE_HEIGHT = 1920;

export const NIGHT = "#0A1428";
export const WINE = "#5C1A2B";
export const GOLD = "#D9BE96";
export const WHITE = "#FFFFFF";

const SIDE = 80;
const TEXT_WIDTH = IMAGE_WIDTH - 2 * SIDE;
const SETUP_TOP = 345;
/** Chrono en haut à gauche, sous la zone de l'interface d'Instagram. */
const CLOCK_TOP = 262;
const CAPTION_BOTTOM = 1480;
const FOOTER_TOP = 1510;
const CAPTION_SIZES = [60, 54, 48, 44, 40, 36];

/** Détourage chargé ; un maillot sans détourage n'a pas d'image et n'est pas dessiné. */
export type RecapImage = { src: string };

export type ImageTexts = {
  t: (key: string, values?: Record<string, string | number>) => string;
  locale: string;
};

export type ScreenImageProps = ImageTexts & {
  screen: Exclude<RecapScreen, { type: "final" }>;
  kind: RecapKind;
  /** Collection d'un seul maillot : l'écran du nombre raconte le premier maillot. */
  single: boolean;
  images: Record<string, RecapImage>;
  /** Minute du chrono de l'écran (`screenMinute`). */
  minute: ScreenMinute;
  /** Pseudo sur le billet d'entrée, null s'il est masqué. */
  username: string | null;
};

// ---------------------------------------------------------------- primitives

/** Satori refuse une clé `transform` vide : elle n'est posée que pour une rotation. */
const rotation = (deg?: number) => (deg ? { transform: `rotate(${deg}deg)` } : {});

function Frame({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <div
      style={{
        width: IMAGE_WIDTH,
        height: IMAGE_HEIGHT,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundColor: bg,
        fontFamily: "Archivo",
        color: WHITE,
      }}
    >
      {children}
    </div>
  );
}

export function Bar(props: { x: number; y: number; w: number; h: number; color: string; rotate?: number; round?: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: props.x,
        top: props.y,
        width: props.w,
        height: props.h,
        backgroundColor: props.color,
        borderRadius: props.round ?? 0,
        ...rotation(props.rotate),
      }}
    />
  );
}

/** Mot géant en Anton, en capitales, jamais renvoyé à la ligne. */
export function Word(props: { text: string; x: number; y: number; size: number; color: string; font?: OgFontKey }) {
  const anton = (props.font ?? "anton") === "anton";
  return (
    <div
      style={{
        position: "absolute",
        left: props.x,
        top: props.y,
        display: "flex",
        fontFamily: anton ? "Anton" : "Archivo",
        fontWeight: anton ? 400 : 700,
        fontSize: props.size,
        lineHeight: 1.12,
        color: props.color,
        whiteSpace: "nowrap",
      }}
    >
      {anton ? props.text.toUpperCase() : props.text}
    </div>
  );
}

/** Maillot détouré ; rien sans détourage (jamais de cadre blanc). */
export function Shirt(props: { image: RecapImage | undefined; x: number; y: number; w: number; rotate?: number }) {
  if (!props.image) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={props.image.src}
      width={props.w}
      height={props.w}
      alt=""
      style={{ position: "absolute", left: props.x, top: props.y, objectFit: "contain", ...rotation(props.rotate) }}
    />
  );
}

/** Bloc de texte placé à l'avance : aucune ligne ne déborde, rien n'est coupé. */
export function TextBlock(props: {
  text: string;
  top?: number;
  bottom?: number;
  sizes?: number[];
  maxLines?: number;
  font?: OgFontKey;
  color?: string;
  width?: number;
  left?: number;
}) {
  const font = props.font ?? "archivoBold";
  const { size, lines } = fitText(props.text, {
    font,
    width: props.width ?? TEXT_WIDTH,
    sizes: props.sizes ?? CAPTION_SIZES,
    maxLines: props.maxLines ?? 3,
  });
  const lineHeight = Math.round(size * 1.25);
  const top = props.top ?? (props.bottom ?? CAPTION_BOTTOM) - lines.length * lineHeight;
  return (
    <div
      style={{
        position: "absolute",
        left: props.left ?? SIDE,
        top,
        display: "flex",
        flexDirection: "column",
        fontFamily: font === "anton" ? "Anton" : "Archivo",
        fontWeight: font === "archivoMedium" ? 500 : font === "anton" ? 400 : 700,
        fontSize: size,
        lineHeight: `${lineHeight}px`,
        color: props.color ?? WHITE,
      }}
    >
      {lines.map((line, i) => (
        <span key={i} style={{ whiteSpace: "nowrap" }}>
          {line}
        </span>
      ))}
    </div>
  );
}

function Setup({ text }: { text: string }) {
  return <TextBlock text={text} top={SETUP_TOP} font="archivoMedium" sizes={[48, 44, 40, 36]} maxLines={2} />;
}

/** Haut du bandeau de la légende : tout ce qui doit rester visible s'arrête au-dessus. */
export function captionTop(text: string, sizes: number[] = CAPTION_SIZES, maxLines = 3): number {
  const { size, lines } = fitText(text, { font: "archivoBold", width: TEXT_WIDTH, sizes, maxLines });
  return CAPTION_BOTTOM - lines.length * Math.round(size * 1.25) - 44;
}

/** Légende sur un bandeau bleu nuit jusqu'en bas : lisible même sur un maillot en cadre blanc. */
export function Caption(props: { text: string; sizes?: number[]; maxLines?: number }) {
  const sizes = props.sizes ?? CAPTION_SIZES;
  const { size, lines } = fitText(props.text, { font: "archivoBold", width: TEXT_WIDTH, sizes, maxLines: props.maxLines ?? 3 });
  const top = CAPTION_BOTTOM - lines.length * Math.round(size * 1.25);
  return (
    <>
      <Bar x={0} y={top - 44} w={IMAGE_WIDTH} h={IMAGE_HEIGHT - top + 44} color={NIGHT} />
      <TextBlock text={props.text} bottom={CAPTION_BOTTOM} sizes={[size]} maxLines={lines.length} />
    </>
  );
}

/** Légende « Jour de match » placée à l'avance : chiffres en or, posée au-dessus du pied de page. */
function matchCaption(text: string, keep: readonly string[] = []): FittedCaption {
  return placeCaption(text, { keep, width: TEXT_WIDTH, bottom: CAPTION_BOTTOM, sizes: CAPTION_SIZES });
}

const captionBox = (c: FittedCaption): Box => ({ x: SIDE, y: c.top, w: TEXT_WIDTH, h: c.height });

function MatchCaption({ caption }: { caption: FittedCaption }) {
  return <NumberCaption caption={caption} x={SIDE} width={TEXT_WIDTH} />;
}

/** Année posée sur une étiquette bleu nuit, devant les maillots. */
function YearTag({ year, x, y }: { year: number; x: number; y: number }) {
  return (
    <div style={{ position: "absolute", left: x, top: y, display: "flex", padding: "4px 24px", backgroundColor: NIGHT }}>
      <span style={{ fontFamily: "Anton", fontSize: 130, lineHeight: 1.1, color: GOLD }}>{year}</span>
    </div>
  );
}

export function Footer({ t }: { t: ImageTexts["t"] }) {
  return (
    <div
      style={{
        position: "absolute",
        left: SIDE,
        right: SIDE,
        top: FOOTER_TOP,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        fontFamily: "Archivo",
        fontSize: 36,
      }}
    >
      <span style={{ fontWeight: 700, letterSpacing: 4, color: WHITE }}>LE VESTIAIRE</span>
      <span style={{ fontWeight: 500, color: GOLD }}>le-vestiaire-foot.fr</span>
    </div>
  );
}

/** « Extérieur », dans la langue de l'image ; vide si le type est inconnu. */
function typeLabel(t: ImageTexts["t"], type: string): string {
  try {
    return t(`JerseyType.${type}`);
  } catch {
    return "";
  }
}

/** « Lyon Extérieur 2010-11 », dans la langue de l'image. */
export function jerseyLabel(t: ImageTexts["t"], jersey: { clubName: string; type: string; season: string }) {
  let type: string;
  try {
    type = t(`JerseyType.${jersey.type}`);
  } catch {
    type = "";
  }
  return [jersey.clubName, type, jersey.season].filter(Boolean).join(" ");
}

/**
 * Couleurs des rangées visibles : il en reste toujours une en or, même quand la place n'en laisse
 * qu'une (le montant principal n'est jamais en bordeaux sur bleu nuit).
 */
export function rowColors(colors: string[], visible: number): string[] {
  const out = Array.from({ length: visible }, (_, i) => colors[i % colors.length]);
  const gold = colors.indexOf(GOLD);
  if (!out.includes(GOLD)) out[gold >= 0 ? Math.min(gold, visible - 1) : visible - 1] = GOLD;
  return out;
}

/** Mot géant répété sur plusieurs rangées, la taille ajustée à la largeur. */
function Rows(props: { text: string; top: number; rows: number; colors: string[]; max: number; bottom?: number }) {
  const { size } = fitText(props.text.toUpperCase(), { font: "anton", width: IMAGE_WIDTH - 40, sizes: sizesUpTo(props.max), maxLines: 1 });
  const step = Math.round(size * 1.05);
  // Une rangée qui passerait sous la légende est retirée plutôt que coupée.
  const fit = props.bottom ? Math.max(1, Math.floor((props.bottom - props.top) / step)) : props.rows;
  const colors = rowColors(props.colors, Math.min(props.rows, fit));
  return (
    <>
      {colors.map((_, i) => (
        <Word key={i} text={props.text} x={20} y={props.top + i * step} size={size} color={colors[i]} />
      ))}
    </>
  );
}

function sizesUpTo(max: number): number[] {
  const sizes: number[] = [];
  for (let s = max; s >= 72; s = Math.round(s * 0.9)) sizes.push(s);
  return [...sizes, 60, 48, 36];
}

// ---------------------------------------------------------------- zones

/** Rectangle en pixels de l'image. */
export type Box = { x: number; y: number; w: number; h: number };
/** Textes clés (la réponse de l'écran) et maillots : un maillot ne couvre jamais un texte clé. */
export type Zones = { keys: Box[]; shirts: Box[] };
type Spot = { x: number; y: number; w: number; r: number };

const GAP = 24;

/** Rectangle occupé par un maillot carré tourné de `r` degrés autour de son centre. */
export function shirtBox({ x, y, w, r }: Spot): Box {
  const rad = (Math.abs(r) * Math.PI) / 180;
  const side = w * (Math.cos(rad) + Math.sin(rad));
  return { x: x + w / 2 - side / 2, y: y + w / 2 - side / 2, w: side, h: side };
}

/** Pousse un maillot à droite et en bas jusqu'à ce qu'il ne dépasse ni `left` ni `top`. */
function keepInside(spot: Spot, left: number, top: number): Spot {
  const box = shirtBox(spot);
  return { ...spot, x: spot.x + Math.max(0, left - box.x), y: spot.y + Math.max(0, top - box.y) };
}

type FittedText = { text: string; size: number; lines: string[]; top: number; left: number; box: Box };

/** Texte placé à l'avance, avec le rectangle réellement occupé. */
function placeText(text: string, font: OgFontKey, sizes: number[], maxLines: number, top: number, width = TEXT_WIDTH, left = SIDE): FittedText {
  const fitted = fitText(text, { font, width, sizes, maxLines });
  const widest = Math.max(...fitted.lines.map((l) => fontMetrics(font).width(l, fitted.size)));
  const h = fitted.lines.length * Math.round(fitted.size * 1.25);
  return { text, ...fitted, top, left, box: { x: left, y: top, w: widest, h } };
}

const bottomOf = (b: Box) => b.y + b.h;

function Fitted({ f, font, color }: { f: FittedText; font: OgFontKey; color?: string }) {
  return <TextBlock text={f.text} top={f.top} left={f.left} font={font} color={color} sizes={[f.size]} maxLines={f.lines.length} />;
}

// ---------------------------------------------------------------- écrans

type Screen<T extends RecapScreen["type"]> = Extract<RecapScreen, { type: T }>;
type Props<T extends RecapScreen["type"]> = ScreenImageProps & { screen: Screen<T> };

function clock(props: ScreenImageProps, label?: string) {
  return <Clock text={clockText(props.minute, label)} x={SIDE} y={CLOCK_TOP} />;
}

/** Date d'entrée du billet : jour de sortie du récap, dans la langue de l'image. */
function entryDate(locale: string): string {
  // Ordre jour / mois de la langue, toujours sur deux chiffres (l'espagnol écrirait « 4/1 »).
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" })
    .formatToParts(RECAP_OPENS_AT)
    .filter((p) => p.type === "day" || p.type === "month")
    .map((p) => p.value.padStart(2, "0"))
    .join(".");
}

const TICKET = { x: 60, y: 1250, w: 960 };

function introLayout({ kind, t }: Props<"intro">) {
  const titleTop = CLOCK_TOP + 100;
  // Saison : « Ta saison » puis « 2026 » en or. Vestiaire : « Ton vestiaire » en or, sur deux lignes au plus.
  const title =
    kind === "LOCKER"
      ? placeText(t("Recap.screens.intro.locker").toUpperCase(), "anton", [200, 170, 140, 110], 2, titleTop)
      : placeText(t("Recap.screens.intro.season").toUpperCase(), "anton", [140, 120, 100], 1, titleTop);
  const year = kind === "LOCKER" ? null : placeText(String(RECAP_YEAR), "anton", [260], 1, bottomOf(title.box) - 10);
  const top = bottomOf((year ?? title).box) + GAP;
  // Le billet passe devant le bas du maillot (un tiers environ).
  const r = 8;
  const turn = Math.cos((r * Math.PI) / 180) + Math.sin((r * Math.PI) / 180);
  const w = Math.floor(Math.min(620, (TICKET.y + 190 - top) / turn));
  const shirt = keepInside({ x: (IMAGE_WIDTH - w) / 2 + 20, y: top + (w * turn - w) / 2, w, r }, -IMAGE_WIDTH, top);
  return { title, year, shirt, zones: { keys: [title.box, ...(year ? [year.box] : [])], shirts: [shirtBox(shirt)] } };
}

function IntroScreen(props: Props<"intro">) {
  const { kind, t, username } = props;
  const { title, year, shirt } = introLayout(props);
  const seat = username ? t("Recap.match.ticket.seat", { username }) : t(kind === "LOCKER" ? "Recap.screens.intro.locker" : "Recap.screens.intro.season");
  return (
    <Frame bg={NIGHT}>
      <ChalkRing x={-130} y={760} d={1340} />
      <ChalkLine x={0} y={1428} w={IMAGE_WIDTH} />
      <Dot x={IMAGE_WIDTH / 2} y={1430} d={20} />
      {clock(props, t("Recap.match.clock.kickoff"))}
      <Fitted f={title} font="anton" color={year ? WHITE : GOLD} />
      {year && <Fitted f={year} font="anton" color={GOLD} />}
      <Shirt image={props.images[props.screen.jersey.jerseyId]} {...shirt} rotate={shirt.r} />
      <Ticket
        {...TICKET}
        stand={kind === "LOCKER" ? t("Recap.match.ticket.locker") : t("Recap.match.ticket.season", { year: RECAP_YEAR })}
        seat={seat}
        entry={t("Recap.match.ticket.entry")}
        date={entryDate(props.locale)}
      />
      <Footer t={t} />
    </Frame>
  );
}

const SCOREBOARD = { x: 86, w: 908, h: 440 };

function countLayout(props: Props<"count">) {
  const { screen, kind, single, t } = props;
  const jersey = screen.jerseys[0];
  const text = single
    ? t("Recap.screens.count.singleCaption", { jersey: jerseyLabel(t, jersey) })
    : kind === "LOCKER"
      ? t("Recap.screens.count.lockerCaption", { count: screen.count })
      : [
          t("Recap.screens.count.caption", { count: screen.count }),
          screen.topPercent === null ? "" : t("Recap.screens.count.top", { percent: screen.topPercent }),
        ].join(" ").trim();
  const caption = matchCaption(text, single ? [jerseyLabel(t, jersey)] : []);
  const setupText = single ? t("Recap.screens.count.singleSetup") : kind === "LOCKER" ? null : t("Recap.screens.count.setup");
  const setup = setupText ? placeText(setupText, "archivoMedium", [48, 44, 40, 36], 2, SETUP_TOP) : null;
  const board: Box = { x: SCOREBOARD.x, y: setup ? bottomOf(setup.box) + GAP + 10 : SETUP_TOP, w: SCOREBOARD.w, h: SCOREBOARD.h };
  // Maillots alignés sous le tableau, droits, au plus 3.
  const top = bottomOf(board) + GAP;
  const shown = screen.jerseys.slice(0, single ? 1 : 3);
  const w = Math.max(0, Math.min(single ? 420 : 320, caption.top - GAP - top));
  const gap = 6;
  const left = (IMAGE_WIDTH - shown.length * w - (shown.length - 1) * gap) / 2;
  const spots = shown.map((_, i) => ({ x: left + i * (w + gap), y: top, w, r: 0 }));
  return { caption, setup, board, spots, zones: { keys: [board, captionBox(caption), ...(setup ? [setup.box] : [])], shirts: spots.map(shirtBox) } };
}

function CountScreen(props: Props<"count">) {
  const { screen, kind, t, images } = props;
  const l = countLayout(props);
  const label = t(kind === "LOCKER" ? "Recap.final.lockerCountLabel" : "Recap.final.countLabel");
  return (
    <Frame bg={WINE}>
      <ChalkRing x={IMAGE_WIDTH / 2 - 330} y={IMAGE_HEIGHT - 300} d={660} />
      {clock(props)}
      {l.setup && <Fitted f={l.setup} font="archivoMedium" />}
      <Scoreboard {...l.board} label={label} value={String(screen.count)} />
      {l.spots.map((spot, i) => (
        <Shirt key={screen.jerseys[i].jerseyId} image={images[screen.jerseys[i].jerseyId]} {...spot} rotate={spot.r} />
      ))}
      <MatchCaption caption={l.caption} />
      <Footer t={t} />
    </Frame>
  );
}

const SCARF_Y = 570;
/** Bas de l'écharpe penchée côté gauche, là où passe le pourcentage. */
const SCARF_BOTTOM = 1020;

function clubLayout(props: Props<"club">) {
  const { screen, t } = props;
  const caption = matchCaption(t("Recap.screens.club.caption", { count: screen.count }));
  const setup = placeText(t("Recap.screens.club.setup"), "archivoMedium", [48, 44, 40, 36], 2, SETUP_TOP);
  const share = placeText(t("Recap.screens.club.share", { percent: screen.sharePercent }), "anton", [190, 170, 150], 1, SCARF_BOTTOM + GAP);
  // Deux maillots à droite du pourcentage, entre l'écharpe et la légende.
  const left = share.box.x + share.box.w + GAP;
  const top = SCARF_BOTTOM - 20;
  // Le maillot tourné de 6° occupe 1,1 fois sa largeur : son bas reste au-dessus de la légende.
  const w = Math.max(0, Math.min(400, Math.floor((caption.top - GAP - top - 30) / 1.05), IMAGE_WIDTH - left));
  const pattern = [
    { x: left + Math.round(w * 0.05), y: top + 30, w, r: -6 },
    { x: IMAGE_WIDTH - w + 20, y: top, w: Math.round(w * 0.9), r: 12 },
  ];
  const spots = pattern.slice(0, Math.min(2, screen.jerseys.length)).map((p) => keepInside(p, left, top));
  return { caption, setup, share, spots, zones: { keys: [setup.box, share.box, captionBox(caption)], shirts: spots.map(shirtBox) } };
}

function ClubScreen(props: Props<"club">) {
  const { screen, t, images } = props;
  const colors = scarfColors(screen.color);
  const l = clubLayout(props);
  return (
    <Frame bg={NIGHT}>
      {clock(props)}
      <Fitted f={l.setup} font="archivoMedium" />
      <Scarf y={SCARF_Y} color={colors.body} ink={colors.text} band={colors.band ?? undefined} name={screen.name} />
      {[...l.spots.keys()].reverse().map((i) => (
        <Shirt key={screen.jerseys[i].jerseyId} image={images[screen.jerseys[i].jerseyId]} {...l.spots[i]} rotate={l.spots[i].r} />
      ))}
      <Fitted f={l.share} font="anton" color={GOLD} />
      <MatchCaption caption={l.caption} />
      <Footer t={t} />
    </Frame>
  );
}

const PITCH = { x: 97, y: 340, w: 886, h: 1140 };

function eraLayout(props: Props<"era">) {
  const { screen, t } = props;
  const mid = PITCH.y + PITCH.h / 2;
  const years = placeText(t("Recap.screens.era.years", { years: screen.years }).toUpperCase(), "anton", [200, 170, 150, 130], 1, 0);
  const yearsBox: Box = { x: (IMAGE_WIDTH - years.box.w) / 2 - 36, y: mid - years.box.h / 2, w: years.box.w + 72, h: years.box.h };
  // Le plus ancien en haut à gauche, son année à droite ; le plus récent en bas à droite, son année à gauche.
  const oldest = { x: 110, y: PITCH.y + 30, w: 380, r: -8 };
  const newest = { x: 590, y: mid + 160, w: 380, r: 8 };
  const label = (text: string, x: number, y: number, width: number) => ({
    year: placeText(text, "anton", [96], 1, y, width, x),
  });
  const oldYear = label(String(screen.oldest.year), 570, PITCH.y + 150, 380).year;
  const newYear = label(String(screen.newest.year), 150, mid + 220, 400).year;
  const oldLabel = placeText(t("Recap.match.era.oldest").toUpperCase(), "archivoBold", [36], 2, bottomOf(oldYear.box) + 4, 380, 574);
  const newLabel = placeText(t("Recap.match.era.newest").toUpperCase(), "archivoBold", [36], 2, bottomOf(newYear.box) + 4, 400, 154);
  return {
    mid,
    years,
    yearsBox,
    oldest,
    newest,
    oldYear,
    newYear,
    oldLabel,
    newLabel,
    zones: { keys: [yearsBox, oldYear.box, newYear.box, oldLabel.box, newLabel.box], shirts: [shirtBox(oldest), shirtBox(newest)] },
  };
}

function EraScreen(props: Props<"era">) {
  const { screen, t, images } = props;
  const l = eraLayout(props);
  return (
    <Frame bg={NIGHT}>
      <ChalkRect x={PITCH.x} y={PITCH.y} w={PITCH.w} h={PITCH.h} />
      <ChalkLine x={PITCH.x} y={l.mid} w={PITCH.w} />
      <ChalkRing x={IMAGE_WIDTH / 2 - 120} y={l.mid - 120} d={240} />
      <ChalkRect x={250} y={PITCH.y} w={580} h={180} />
      <ChalkRect x={250} y={PITCH.y + PITCH.h - 180} w={580} h={180} />
      {clock(props)}
      <Shirt image={images[screen.oldest.jersey.jerseyId]} {...l.oldest} rotate={l.oldest.r} />
      <Shirt image={images[screen.newest.jersey.jerseyId]} {...l.newest} rotate={l.newest.r} />
      <Fitted f={l.oldYear} font="anton" color={GOLD} />
      <Fitted f={l.oldLabel} font="archivoBold" color={MUTED} />
      <Fitted f={l.newYear} font="anton" color={GOLD} />
      <Fitted f={l.newLabel} font="archivoBold" color={MUTED} />
      <div style={{ position: "absolute", left: l.yearsBox.x, top: l.yearsBox.y, width: l.yearsBox.w, display: "flex", justifyContent: "center", backgroundColor: NIGHT }}>
        <span style={{ fontFamily: "Anton", fontSize: l.years.size, lineHeight: 1.25, whiteSpace: "nowrap" }}>{l.years.lines.join(" ")}</span>
      </div>
      <Footer t={t} />
    </Frame>
  );
}

const CARD = { x: 182, y: 340, h: 820 };

function GemScreen(props: Props<"gem">) {
  const { screen, t, images } = props;
  const jersey = screen.jersey;
  const label = jerseyLabel(t, jersey);
  const caption = matchCaption(t("Recap.screens.gem.caption", { jersey: label }), [label]);
  const image = images[jersey.jerseyId];
  return (
    <Frame bg={NIGHT}>
      <ChalkRing x={216} y={-330} d={650} />
      <ChalkLine x={0} y={-10} w={IMAGE_WIDTH} />
      {clock(props)}
      <CollectorCard
        {...CARD}
        number="Nº 01"
        tag={t("Recap.screens.gem.word")}
        title={`${jersey.clubName} ${jersey.season}`}
        sub={`${typeLabel(t, jersey.type)} · ${t("Recap.match.gem.best")}`}
      >
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.src} width={560} height={470} alt="" style={{ position: "absolute", left: 87, top: 115, objectFit: "contain" }} />
        )}
      </CollectorCard>
      <MatchCaption caption={caption} />
      <Footer t={t} />
    </Frame>
  );
}

function profileLayout(props: Props<"profile">) {
  const { screen, t } = props;
  const key: RecapProfileKey = screen.key;
  const oneIn = screen.oneIn === null ? "" : ` ${t("Recap.screens.profile.oneIn", { n: screen.oneIn })}.`;
  const caption = matchCaption(`${t(`Recap.profiles.${key}.phrase`)}${oneIn}`);
  const position = placeText(
    t("Recap.match.profile.position", { position: t(`Recap.match.positions.${key}`) }).toUpperCase(),
    "anton",
    [70, 62, 54, 46],
    2,
    SETUP_TOP - 10
  );
  const title = placeText(t(`Recap.profiles.${key}.name`).toUpperCase(), "anton", [150, 130, 110, 96, 84], 2, bottomOf(position.box));
  // Le tableau prend la place entre le nom et la légende.
  const top = bottomOf(title.box) + GAP;
  const w = Math.max(0, Math.min(880, Math.floor((caption.top - GAP - top) / (BOARD_HEIGHT / 100))));
  const board = { x: (IMAGE_WIDTH - w) / 2, y: top, w };
  const shirts = screen.jerseys.length > 0 ? [boardShirtBox(key, board.x, board.y, w)] : [];
  return { caption, position, title, board, zones: { keys: [position.box, title.box, captionBox(caption)], shirts } };
}

function ProfileScreen(props: Props<"profile">) {
  const { screen, t, images } = props;
  const l = profileLayout(props);
  const jersey = screen.jerseys[0];
  return (
    <Frame bg={WINE}>
      {clock(props, t("Recap.match.clock.position"))}
      <Fitted f={l.position} font="anton" />
      <Fitted f={l.title} font="anton" color={GOLD} />
      <TacticsBoard
        {...l.board}
        profileKey={screen.key}
        image={jersey ? images[jersey.jerseyId] : undefined}
        label={t("Recap.match.profile.you", { position: t(`Recap.match.positions.${screen.key}`) })}
        bench={t("Recap.match.profile.bench")}
      />
      <MatchCaption caption={l.caption} />
      <Footer t={t} />
    </Frame>
  );
}

function PlayerScreen(props: Props<"player">) {
  const { screen, t } = props;
  const big = screen.number === null ? `×${screen.count}` : String(screen.number);
  const caption = matchCaption(t("Recap.screens.player.caption", { count: screen.count }));
  const setup = placeText(t("Recap.screens.player.setup"), "archivoMedium", [48, 44, 40, 36], 2, SETUP_TOP);
  // Le dos floqué (840 px de haut) se cale entre l'accroche et la légende.
  const y = Math.min(bottomOf(setup.box) + GAP + 40, caption.top - GAP - 850);
  return (
    <Frame bg={WINE}>
      {clock(props)}
      <Fitted f={setup} font="archivoMedium" />
      <FlockedBack x={194} y={y} name={screen.name} big={big} />
      <MatchCaption caption={caption} />
      <Footer t={t} />
    </Frame>
  );
}

function wishLayout(props: Props<"wish">) {
  const { screen, t } = props;
  const label = jerseyLabel(t, screen.jersey);
  const caption = matchCaption(t("Recap.screens.wish.caption", { jersey: label }), [label]);
  const next = placeText(t("Recap.match.wish.next").toUpperCase(), "anton", [76, 66, 56], 1, SETUP_TOP);
  const year = placeText("2027", "anton", [150], 1, bottomOf(next.box) - 10);
  const top = bottomOf(year.box) + GAP;
  const h = Math.max(0, Math.min(640, caption.top - GAP - top));
  const shirt = { x: (IMAGE_WIDTH - h) / 2, y: top, w: h, r: 0 };
  return { caption, next, year, shirt, zones: { keys: [next.box, year.box, captionBox(caption)], shirts: [shirtBox(shirt)] } };
}

function WishScreen(props: Props<"wish">) {
  const { screen, t, images } = props;
  const l = wishLayout(props);
  return (
    <Frame bg={NIGHT}>
      <ChalkRing x={-330} y={1040} d={650} />
      {clock(props, t("Recap.match.clock.transfer"))}
      <Fitted f={l.next} font="anton" color={MUTED} />
      <Fitted f={l.year} font="anton" />
      <Stamp x={610} y={l.year.box.y + 20} text={t("Recap.match.wish.stamp")} />
      <Shirt image={images[screen.jersey.jerseyId]} {...l.shirt} />
      <MatchCaption caption={l.caption} />
      <Footer t={t} />
    </Frame>
  );
}

/** Zones de l'écran, pour vérifier qu'aucun maillot ne couvre un texte clé. */
export function screenZones(props: ScreenImageProps): Zones {
  const { screen } = props;
  switch (screen.type) {
    case "intro":
      return introLayout({ ...props, screen }).zones;
    case "count":
      return countLayout({ ...props, screen }).zones;
    case "club":
      return clubLayout({ ...props, screen }).zones;
    case "era":
      return eraLayout({ ...props, screen }).zones;
    case "profile":
      return profileLayout({ ...props, screen }).zones;
    case "wish":
      return wishLayout({ ...props, screen }).zones;
    default:
      return { keys: [], shirts: [] };
  }
}

export function ScreenImage(props: ScreenImageProps) {
  const { screen } = props;
  switch (screen.type) {
    case "intro":
      return <IntroScreen {...props} screen={screen} />;
    case "count":
      return <CountScreen {...props} screen={screen} />;
    case "club":
      return <ClubScreen {...props} screen={screen} />;
    case "era":
      return <EraScreen {...props} screen={screen} />;
    case "gem":
      return <GemScreen {...props} screen={screen} />;
    case "profile":
      return <ProfileScreen {...props} screen={screen} />;
    case "player":
      return <PlayerScreen {...props} screen={screen} />;
    case "wish":
      return <WishScreen {...props} screen={screen} />;
  }
}
