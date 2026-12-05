import type { CSSProperties, ReactNode } from "react";
import { BOARD, POSITIONS, positionSpot, type Point } from "../positions";
import { fitPieces, fitText, fontMetrics, numberPieces, type Piece } from "../text-size";
import type { RecapProfileKey } from "@/types/recap";

// Objets de la direction « Jour de match » (spec §17) : lignes de craie, chrono, billet, tableau
// d'affichage, écharpe, carte de collection, tableau tactique, dos floqué, tampon, feuille de match.
// Satori : flexbox et position absolue, couleurs pleines, aucun dégradé. `transformOrigin` est ignoré :
// une rotation se fait autour du centre de l'élément.

export const NIGHT = "#0A1428";
export const WINE = "#5C1A2B";
export const GOLD = "#D9BE96";
export const WHITE = "#FFFFFF";
export const MUTED = "#A9B3C7";
/** Craie : lignes du terrain, discrètes. */
export const CHALK = "#FFFFFF33";
/** Craie appuyée : pions, pointillés de la feuille de match. */
export const CHALK2 = "#FFFFFF66";

export const NUMBER_FONT = "ArchivoNumber";
/** La police des chiffres est étroite : +10 % pour qu'ils pèsent comme le texte (spec §17). */
export const NUMBER_SCALE = 1.1;

const abs = (x: number, y: number, style: CSSProperties = {}): CSSProperties => ({ position: "absolute", left: x, top: y, display: "flex", ...style });
/** Satori refuse une clé `transform` vide : elle n'est posée que pour une rotation. */
const rotation = (deg?: number): CSSProperties => (deg ? { transform: `rotate(${deg}deg)` } : {});

// ---------------------------------------------------------------- craie

export function ChalkLine({ x, y, w, h = 5 }: { x: number; y: number; w: number; h?: number }) {
  return <div style={abs(x, y, { width: w, height: h, backgroundColor: CHALK })} />;
}

export function ChalkRing({ x, y, d, color = CHALK }: { x: number; y: number; d: number; color?: string }) {
  return <div style={abs(x, y, { width: d, height: d, borderRadius: d / 2, border: `5px solid ${color}` })} />;
}

export function ChalkRect({ x, y, w, h, color = CHALK, width = 5 }: { x: number; y: number; w: number; h: number; color?: string; width?: number }) {
  return <div style={abs(x, y, { width: w, height: h, border: `${width}px solid ${color}` })} />;
}

export function Dot({ x, y, d, color = CHALK2 }: { x: number; y: number; d: number; color?: string }) {
  return <div style={abs(x - d / 2, y - d / 2, { width: d, height: d, borderRadius: d / 2, backgroundColor: color })} />;
}

/** Trait pointillé d'un point à l'autre, posé par son milieu (rotation autour du centre). */
export function Dashed({ x1, y1, x2, y2, color = GOLD, width = 5 }: { x1: number; y1: number; x2: number; y2: number; color?: string; width?: number }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <div
      style={abs((x1 + x2) / 2 - len / 2, (y1 + y2) / 2 - width / 2, {
        width: len,
        height: 0,
        borderTop: `${width}px dashed ${color}`,
        ...rotation(angle),
      })}
    />
  );
}

// ---------------------------------------------------------------- chrono

/** « 45'+2 », « 1' · coup d'envoi ». */
export function clockText(minute: { minute: number; added: number }, label?: string): string {
  const time = minute.added ? `${minute.minute}'+${minute.added}` : `${minute.minute}'`;
  return label ? `${time} · ${label}` : time;
}

export function Clock({ text, x, y }: { text: string; x: number; y: number }) {
  return (
    <div style={abs(x, y, { backgroundColor: GOLD, color: NIGHT, borderRadius: 40, padding: "8px 24px", fontSize: 34, fontWeight: 700, letterSpacing: 4, whiteSpace: "nowrap" })}>
      {text.toUpperCase()}
    </div>
  );
}

// ---------------------------------------------------------------- légende aux chiffres en or

export type FittedCaption = { size: number; lines: Piece[][]; top: number; height: number };

/** Légende placée à l'avance, posée sur `bottom` : chiffres en or, police des chiffres. */
export function placeCaption(
  text: string,
  options: { keep?: readonly string[]; width: number; bottom: number; sizes: readonly number[]; maxLines?: number }
): FittedCaption {
  const { size, lines } = fitPieces(numberPieces(text, options.keep), {
    width: options.width,
    sizes: options.sizes,
    maxLines: options.maxLines ?? 3,
    numberScale: NUMBER_SCALE,
  });
  const height = lines.length * Math.round(size * 1.25);
  return { size, lines, top: options.bottom - height, height };
}

export function NumberCaption({ caption, x, width }: { caption: FittedCaption; x: number; width: number }) {
  const { size, lines, top } = caption;
  const gap = Math.round(size * 0.28);
  return (
    <div style={abs(x, top, { width, flexDirection: "column" })}>
      {lines.map((line, i) => (
        <div key={i} style={{ display: "flex", alignItems: "baseline", height: Math.round(size * 1.25) }}>
          {line.map((p, k) => (
            <span
              key={k}
              style={{
                fontFamily: p.number ? NUMBER_FONT : "Archivo",
                fontWeight: p.number ? 400 : 700,
                fontSize: p.number ? Math.round(size * NUMBER_SCALE) : size,
                color: p.number ? GOLD : WHITE,
                marginLeft: k === 0 || p.glue ? 0 : gap,
                lineHeight: 1,
                whiteSpace: "nowrap",
              }}
            >
              {p.text}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- objets

/** Billet d'entrée (intro), penché, talon détachable en pointillés. Textes à 36 px au moins. */
export function Ticket(props: { x: number; y: number; w: number; stand: string; seat: string; entry: string; date: string }) {
  const stub = 230;
  const pad = 30;
  const inner = props.w - stub - 2 * pad;
  const stand = fitText(props.stand.toUpperCase(), { font: "archivoBold", width: inner, sizes: [36], maxLines: 2 });
  const seat = fitText(props.seat.toUpperCase(), { font: "anton", width: inner, sizes: [62, 54, 46, 40], maxLines: 1 });
  const entry = fitText(props.entry.toUpperCase(), { font: "archivoBold", width: stub - 30, sizes: [36], maxLines: 1 });
  return (
    <div style={abs(props.x, props.y, { width: props.w, backgroundColor: GOLD, color: NIGHT, borderRadius: 22, ...rotation(-4) })}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: props.w - stub, padding: `24px ${pad}px` }}>
        {stand.lines.map((line, i) => (
          <span key={i} style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.2, whiteSpace: "nowrap" }}>
            {line}
          </span>
        ))}
        <span style={{ fontFamily: "Anton", fontSize: seat.size, lineHeight: 1.15, whiteSpace: "nowrap" }}>{seat.lines.join(" ")}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: stub, flexShrink: 0, borderLeft: `6px dashed ${NIGHT}` }}>
        <span style={{ fontSize: 36, fontWeight: 700, whiteSpace: "nowrap" }}>{entry.lines.join(" ")}</span>
        <span style={{ fontFamily: "Anton", fontSize: 66, lineHeight: 1.1 }}>{props.date}</span>
      </div>
    </div>
  );
}

/** Tableau d'affichage (nombre) : rangée d'ampoules, libellé, score en or. */
export function Scoreboard(props: { x: number; y: number; w: number; h: number; label: string; value: string }) {
  const value = fitText(props.value, { font: "anton", width: props.w - 80, sizes: [250, 220, 190, 160], maxLines: 1 });
  const label = fitText(props.label.toUpperCase(), { font: "archivoBold", width: props.w - 120, sizes: [36], maxLines: 2 });
  return (
    <div
      style={abs(props.x, props.y, {
        width: props.w,
        height: props.h,
        backgroundColor: NIGHT,
        border: `8px solid ${GOLD}`,
        borderRadius: 32,
        flexDirection: "column",
        alignItems: "center",
      })}
    >
      <div style={{ display: "flex", justifyContent: "space-between", width: props.w - 128, marginTop: 34 }}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#D9BE968C" }} />
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 26 }}>
        {label.lines.map((line, i) => (
          <span key={i} style={{ fontSize: 36, fontWeight: 700, letterSpacing: 2, color: MUTED, whiteSpace: "nowrap" }}>
            {line}
          </span>
        ))}
      </div>
      <span style={{ fontFamily: "Anton", fontSize: value.size, lineHeight: 1.05, color: GOLD, whiteSpace: "nowrap" }}>{props.value}</span>
    </div>
  );
}

/** Écharpe aux couleurs du club, en travers de l'écran, bords blancs et liserés bordeaux. */
export function Scarf(props: { y: number; color: string; ink: string; name: string; band?: string }) {
  const width = 1512;
  const name = fitText(props.name.toUpperCase(), { font: "anton", width: 860, sizes: [96, 84, 72, 64, 56], maxLines: 2 });
  return (
    <div
      style={abs(-216, props.y, {
        width,
        height: 270,
        backgroundColor: props.color,
        borderTop: `16px solid ${WHITE}`,
        borderBottom: `16px solid ${WHITE}`,
        alignItems: "center",
        justifyContent: "center",
        ...rotation(-9),
      })}
    >
      {props.band && <div style={{ position: "absolute", left: 0, top: 40, width, height: 158, backgroundColor: props.band }} />}
      <div style={{ position: "absolute", left: 0, top: 10, width, height: 14, backgroundColor: WINE }} />
      <div style={{ position: "absolute", left: 0, bottom: 10, width, height: 14, backgroundColor: WINE }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {name.lines.map((line, i) => (
          <span key={i} style={{ fontFamily: "Anton", fontSize: name.size, lineHeight: 1.1, letterSpacing: name.lines.length > 1 ? 3 : 9, color: props.ink, whiteSpace: "nowrap" }}>
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Carte de collection numérotée (pépite), bordée d'or. */
export function CollectorCard(props: { x: number; y: number; h?: number; number: string; tag: string; title: string; sub: string; children?: ReactNode }) {
  const w = 756;
  const h = props.h ?? 940;
  const title = fitText(props.title.toUpperCase(), { font: "anton", width: w - 100, sizes: [78, 68, 58, 48], maxLines: 1 });
  return (
    <div style={abs(props.x, props.y, { width: w, height: h, backgroundColor: WINE, border: `11px solid ${GOLD}`, borderRadius: 44, overflow: "hidden", ...rotation(-4) })}>
      <span style={{ position: "absolute", left: 40, top: 26, fontFamily: "Anton", fontSize: 66, color: GOLD }}>{props.number}</span>
      <span style={{ position: "absolute", right: 40, top: 40, backgroundColor: GOLD, color: NIGHT, borderRadius: 40, padding: "6px 22px", fontSize: 30, fontWeight: 700, letterSpacing: 5 }}>
        {props.tag.toUpperCase()}
      </span>
      {props.children}
      <div style={{ position: "absolute", left: 0, bottom: 0, width: w - 22, height: 220, backgroundColor: NIGHT, borderTop: `6px solid ${GOLD}`, display: "flex", flexDirection: "column", padding: "28px 40px" }}>
        <span style={{ fontFamily: "Anton", fontSize: title.size, lineHeight: 1.1, whiteSpace: "nowrap" }}>{title.lines.join(" ")}</span>
        <span style={{ fontSize: 36, fontWeight: 500, color: GOLD, marginTop: 6, whiteSpace: "nowrap" }}>{props.sub}</span>
      </div>
    </div>
  );
}

/** Tampon « officiel » penché (envie). */
export function Stamp({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <div style={abs(x, y, { border: `9px solid ${GOLD}`, borderRadius: 22, padding: "12px 30px", fontFamily: "Anton", fontSize: 92, letterSpacing: 6, color: GOLD, whiteSpace: "nowrap", ...rotation(8) })}>
      {text.toUpperCase()}
    </div>
  );
}

/** Dos de maillot floqué (joueur) : nom et numéro, ou « ×N » sans numéro. */
export function FlockedBack({ x, y, name, big }: { x: number; y: number; name: string; big: string }) {
  const nameFit = fitText(name.toUpperCase(), { font: "anton", width: 500, sizes: [92, 80, 70, 60, 50], maxLines: 1 });
  const bigFit = fitText(big, { font: "anton", width: 500, sizes: [400, 340, 300, 260, 220], maxLines: 1 });
  return (
    <>
      <div style={abs(x - 60, y + 40, { width: 240, height: 290, backgroundColor: NIGHT, borderRadius: 22, ...rotation(28) })} />
      <div style={abs(x + 512, y + 40, { width: 240, height: 290, backgroundColor: NIGHT, borderRadius: 22, ...rotation(-28) })} />
      <div style={abs(x + 65, y + 60, { width: 562, height: 780, backgroundColor: NIGHT, borderRadius: "22px 22px 44px 44px" })} />
      <div style={abs(x + 226, y + 36, { width: 240, height: 78, backgroundColor: WINE, borderRadius: "0 0 120px 120px", borderBottom: `9px solid ${GOLD}` })} />
      <div style={abs(x + 65, y + 200, { width: 562, justifyContent: "center", fontFamily: "Anton", fontSize: nameFit.size, lineHeight: 1.05, whiteSpace: "nowrap" })}>
        {nameFit.lines.join(" ")}
      </div>
      <div style={abs(x + 65, y + 320, { width: 562, justifyContent: "center", fontFamily: "Anton", fontSize: bigFit.size, lineHeight: 1, color: GOLD, whiteSpace: "nowrap" })}>
        {big}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- tableau tactique

/** Hauteur du tableau en centièmes de sa largeur : terrain, banc, libellé du banc dessous. */
export const BOARD_HEIGHT = 84;

/** Rectangle du maillot posé sur le tableau, en pixels de l'image (pour les zones). */
export function boardShirtBox(key: RecapProfileKey, x: number, y: number, w: number) {
  const u = w / 100;
  const px = (v: number) => 4 * u + v * 0.92 * u;
  const { point, bench } = positionSpot(key);
  const [sx, sy] = [px(point[0]), bench ? 71 * u : px(point[1])];
  const side = bench ? 14 * u : 24 * u;
  return { x: x + sx - side / 2, y: y + sy - (bench ? 8 * u : side / 2), w: side, h: side };
}

/**
 * Tableau tactique en 4-2-3-1 (profil) : le maillot du membre est posé au poste de son profil.
 * `w` = largeur ; hauteur `BOARD_HEIGHT` / 100 × w. Sans détourage, un pion doré marque le poste.
 */
export function TacticsBoard(props: { x: number; y: number; w: number; profileKey: RecapProfileKey; image?: { src: string }; label: string; bench: string }) {
  const { x, y, w, profileKey, image } = props;
  const u = w / 100;
  const px = (v: number) => 4 * u + v * 0.92 * u;
  const p = POSITIONS[profileKey];
  const line = 0.45 * u;
  const base = BOARD.base as Record<string, Point>;
  const pt = (k: string): Point => (k === "add" && p.add ? p.add : base[k]);
  const { point, bench } = positionSpot(profileKey);
  const sx = px(point[0]);
  const sy = bench ? 71 * u : px(point[1]);
  // Textes à 36 px au moins sur l'image (spec §17), quelle que soit la taille du tableau.
  const label = fitText(props.label.toUpperCase(), { font: "archivoBold", width: 84 * u, sizes: [44, 40, 36], maxLines: 1 });
  const half = fontMetrics("archivoBold").width(label.lines.join(" "), label.size) / 2 + 0.3 * u * label.lines.join(" ").length / 2;
  // Sur le banc, le nom du poste prend la place du libellé du banc, sous le rectangle.
  const labelTop = bench ? 77 * u : sy + (p.labelAbove || sy > 50 * u ? -16 * u : 13 * u);
  const labelCenter = bench ? 4 * u + half : Math.min(Math.max(p.ghosts ? px(50) : sx, 4 * u + half), 96 * u - half);
  const shirtAt = p.ghosts ? { sx: px(base.m1[0]), sy: px(base.m1[1]) } : { sx, sy };
  return (
    <div style={abs(x, y, { width: w, height: BOARD_HEIGHT * u, backgroundColor: NIGHT, borderRadius: 3 * u })}>
      <div style={abs(4 * u, 4 * u, { width: 92 * u, height: 58.9 * u, border: `${line}px solid ${CHALK}` })} />
      <div style={abs(px(50), 4 * u, { width: line, height: 58.9 * u, backgroundColor: CHALK })} />
      <div style={abs(px(50) - 8 * u, px(32) - 8 * u, { width: 16 * u, height: 16 * u, borderRadius: 8 * u, border: `${line}px solid ${CHALK}` })} />
      <div style={abs(4 * u, px(14), { width: 13 * u, height: 33 * u, border: `${line}px solid ${CHALK}` })} />
      <div style={abs(px(100) - 13 * u, px(14), { width: 13 * u, height: 33 * u, border: `${line}px solid ${CHALK}` })} />
      <div style={abs(4 * u, 66 * u, { width: 92 * u, height: 10 * u, border: `${line}px dashed ${CHALK}`, borderRadius: 1.5 * u })} />
      {!bench && (
      <span style={{ position: "absolute", left: 4 * u, top: 77 * u, fontSize: 36, fontWeight: 700, letterSpacing: 0.3 * u, color: MUTED, whiteSpace: "nowrap" }}>
        {props.bench.toUpperCase()}
      </span>
      )}
      {p.tunnel && (
        <div style={abs(px(50) - 5 * u, 62.9 * u, { width: 10 * u, height: 3.4 * u, borderLeft: `${line}px solid ${GOLD}`, borderRight: `${line}px solid ${GOLD}`, borderBottom: `${line}px solid ${GOLD}` })} />
      )}
      {(p.run ?? []).slice(1).map((b, i) => {
        const a = p.run![i];
        return <Dashed key={`r${i}`} x1={px(a[0])} y1={px(a[1])} x2={px(b[0])} y2={px(b[1])} width={0.5 * u} />;
      })}
      {(p.pass ?? []).map(([a, b], i) => (
        <Dashed key={`p${i}`} x1={px(pt(a)[0])} y1={px(pt(a)[1])} x2={px(pt(b)[0])} y2={px(pt(b)[1])} width={0.5 * u} />
      ))}
      {Object.entries(base)
        .filter(([k]) => k !== p.at && !(p.ghosts ?? []).includes(k as never))
        .map(([k, [bx, by]]) => (
          <Dot key={k} x={px(bx)} y={px(by)} d={3.6 * u} />
        ))}
      {(p.wall ?? []).map(([wx, wy], i) => (
        <div key={`w${i}`} style={abs(px(wx) - 0.7 * u, px(wy) - 2.2 * u, { width: 1.4 * u, height: 4.4 * u, borderRadius: 0.7 * u, backgroundColor: WHITE })} />
      ))}
      {(p.ghosts ?? []).map((k) => (
        <div key={`g${k}`} style={abs(px(base[k][0]) - 4 * u, px(base[k][1]) - 4 * u, { width: 8 * u, height: 8 * u, borderRadius: 4 * u, border: `${0.6 * u}px solid ${GOLD}` })} />
      ))}
      {!p.ghosts && <Dot x={sx} y={sy} d={14 * u} color="#D9BE9640" />}
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image.src}
          width={bench ? 14 * u : 24 * u}
          height={bench ? 14 * u : 24 * u}
          alt=""
          style={{
            position: "absolute",
            left: shirtAt.sx - (bench ? 7 : 12) * u,
            top: shirtAt.sy - (bench ? 8 : 12) * u,
            objectFit: "contain",
            ...rotation(-6),
          }}
        />
      ) : (
        !p.ghosts && <Dot x={sx} y={sy} d={7 * u} color={GOLD} />
      )}
      {p.armband && (
        <div style={abs(sx + 6 * u, sy - 11 * u, { width: 5 * u, height: 5 * u, borderRadius: 2.5 * u, backgroundColor: NIGHT, border: `${0.4 * u}px solid ${GOLD}`, color: GOLD, fontFamily: "Anton", fontSize: 3 * u, alignItems: "center", justifyContent: "center" })}>
          C
        </div>
      )}
      <span style={{ position: "absolute", left: labelCenter - 46 * u, top: labelTop, width: 92 * u, display: "flex", justifyContent: "center", fontSize: label.size, fontWeight: 700, letterSpacing: 0.3 * u, color: GOLD, whiteSpace: "nowrap" }}>
        {label.lines.join(" ")}
      </span>
    </div>
  );
}
