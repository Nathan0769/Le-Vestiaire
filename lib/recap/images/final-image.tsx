import type { RecapKind, RecapScreen } from "@/types/recap";
import { fitText, fontMetrics } from "../text-size";
import { RECAP_YEAR } from "../window";
import { CHALK, CHALK2, MUTED, clockText } from "./match-parts";
import { GOLD, IMAGE_HEIGHT, IMAGE_WIDTH, NIGHT, Shirt, WHITE, type ImageTexts, type RecapImage } from "./screen-image";

// Carte finale du récap, en feuille de match (direction « Jour de match », spec §17), à la première personne.
// Jamais l'envie, jamais la valeur totale du vestiaire (choix de Nathan, 02/12/2026).

type FinalScreen = Extract<RecapScreen, { type: "final" }>;

export type FinalImageProps = ImageTexts & {
  screen: FinalScreen;
  kind: RecapKind;
  /** Null : pseudo masqué. */
  username: string | null;
  showPlayer: boolean;
  images: Record<string, RecapImage>;
  qrDataUri: string;
};

type Row = { k: string; v: string; sub: string };

const SIDE = 76;
const INNER = IMAGE_WIDTH - 2 * SIDE;
const ROW_SIZES = [56, 50, 44, 40, 36];
const LABEL_SIZE = 36;
const MIN_DOTS = 60;

function monthName(locale: string, month: number): string {
  const name = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(Date.UTC(2026, month - 1, 15));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function jerseyType(t: ImageTexts["t"], type: string): string {
  try {
    return t(`JerseyType.${type}`);
  } catch {
    return "";
  }
}

/** Lignes de la feuille de match : le nombre d'abord, puis au plus 5 lignes. */
function rows(props: FinalImageProps): Row[] {
  const { screen: s, kind, t, locale } = props;
  if (s.single) {
    const out: Row[] = [
      { k: t("Recap.final.firstJersey"), v: s.single.jersey.clubName, sub: "" },
      { k: t("Recap.final.jerseySeason"), v: s.single.jersey.season, sub: jerseyType(t, s.single.jersey.type) },
    ];
    if (s.single.addedMonth) out.push({ k: t("Recap.final.addedIn"), v: monthName(locale, s.single.addedMonth), sub: String(RECAP_YEAR) });
    return out;
  }
  const out: Row[] = [
    {
      k: t(kind === "LOCKER" ? "Recap.final.lockerCountLabel" : "Recap.final.countLabel"),
      v: String(s.count),
      sub: s.topPercent === null || kind === "LOCKER" ? "" : t("Recap.match.final.top", { percent: s.topPercent }),
    },
  ];
  if (s.club) out.push({ k: t("Recap.final.club"), v: s.club.name, sub: t("Recap.screens.club.share", { percent: s.club.sharePercent }) });
  if (s.profile) out.push({ k: t("Recap.final.profile"), v: t(`Recap.profiles.${s.profile.key}.title`), sub: t(`Recap.match.positions.${s.profile.key}`) });
  if (s.player && props.showPlayer) {
    out.push({ k: t("Recap.final.player"), v: s.player.number === null ? s.player.name : `${s.player.name} ${s.player.number}`, sub: `×${s.player.count}` });
  }
  if (s.era) out.push({ k: t("Recap.final.era"), v: t("Recap.final.eraValue", { years: s.era.years }), sub: `${s.era.firstYear}-${s.era.lastYear}` });
  if (s.month) out.push({ k: t("Recap.final.month"), v: monthName(locale, s.month.month), sub: t("Recap.final.monthSub", { count: s.month.count }) });
  if (s.tour) out.push({ k: t("Recap.final.tour"), v: t("Recap.final.tourClubs", { count: s.tour.clubs }), sub: t("Recap.final.tourLeagues", { count: s.tour.leagues }) });
  return out.slice(0, 6);
}

/**
 * Ligne placée à l'avance : valeur et détail sur une ligne, à droite des pointillés. Le détail saute
 * avant que la valeur ne descende sous 36 px.
 */
function fitRow(row: Row): { k: string; v: string; sub: string; size: number } {
  const anton = fontMetrics("anton");
  const bold = fontMetrics("archivoMedium");
  const room = INNER - bold.width(row.k, LABEL_SIZE) - MIN_DOTS - 36;
  const v = row.v.toUpperCase();
  const sub = row.sub ? `· ${row.sub.toUpperCase()}` : "";
  for (const withSub of sub ? [true, false] : [false]) {
    // Avec son détail, une ligne garde au moins 44 px ; sinon le détail saute.
    for (const size of withSub ? ROW_SIZES.filter((z) => z >= 44) : ROW_SIZES) {
      const w = anton.width(v, size) + (withSub ? anton.width(` ${sub}`, size) : 0);
      if (w <= room) return { k: row.k, v, sub: withSub ? sub : "", size };
    }
  }
  return { k: row.k, v: fitText(v, { font: "anton", width: room, sizes: [36], maxLines: 1 }).lines[0] ?? v, sub: "", size: 36 };
}

function SheetLine({ row }: { row: ReturnType<typeof fitRow> }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 18, height: 74 }}>
      <span style={{ fontSize: LABEL_SIZE, fontWeight: 500, color: MUTED, whiteSpace: "nowrap", paddingBottom: 8 }}>{row.k}</span>
      <div style={{ display: "flex", flexGrow: 1, borderBottom: `5px dashed ${CHALK}`, marginBottom: 18 }} />
      <span style={{ fontFamily: "Anton", fontSize: row.size, lineHeight: 1.1, whiteSpace: "nowrap" }}>{row.v}</span>
      {row.sub && <span style={{ fontFamily: "Anton", fontSize: row.size, lineHeight: 1.1, color: GOLD, whiteSpace: "nowrap" }}>{row.sub}</span>}
    </div>
  );
}

export function FinalImage(props: FinalImageProps) {
  const { screen, kind, t, images } = props;
  const single = screen.single;
  const gems = single ? [single.jersey] : screen.gems;
  // Ordre d'affichage : 2e, 1re (au centre, plus grande), 3e.
  const podium = gems.length === 3 ? [gems[1], gems[0], gems[2]] : gems.length === 2 ? [gems[1], gems[0]] : gems;
  const rank = (jerseyId: string) => gems.findIndex((g) => g.jerseyId === jerseyId) + 1;
  const title = t(kind === "LOCKER" ? "Recap.screens.intro.locker" : "Recap.screens.intro.season").toUpperCase();
  const titleSize = fitText(kind === "SEASON" ? `${title} ${RECAP_YEAR}` : title, { font: "anton", width: INNER, sizes: [124, 110, 96, 84, 72], maxLines: 1 }).size;
  const header = `${clockText({ minute: 90, added: 0 })} · ${t("Recap.match.final.sheet")}`.toUpperCase();

  return (
    <div style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT, display: "flex", position: "relative", backgroundColor: NIGHT, color: WHITE, fontFamily: "Archivo" }}>
      <div style={{ position: "absolute", left: SIDE, top: 262, display: "flex", fontSize: 36, fontWeight: 700, letterSpacing: 6, color: GOLD, whiteSpace: "nowrap" }}>{header}</div>
      <div style={{ position: "absolute", left: SIDE, top: 310, display: "flex", fontFamily: "Anton", fontSize: titleSize, lineHeight: 1.1, whiteSpace: "nowrap" }}>
        <span>{title}</span>
        {kind === "SEASON" && <span style={{ color: GOLD, marginLeft: Math.round(titleSize * 0.22) }}>{RECAP_YEAR}</span>}
      </div>
      {props.username && (
        <span style={{ position: "absolute", left: SIDE, top: 455, fontSize: 40, fontWeight: 500, color: GOLD }}>@{props.username}</span>
      )}

      {/* Podium des maillots les mieux cotés, sans leur montant. */}
      <div style={{ position: "absolute", left: SIDE, top: 520, width: INNER, height: 420, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 10 }}>
        {podium.map((g) => {
          const first = rank(g.jerseyId) === 1;
          const w = first ? 340 : 260;
          return (
            <div key={g.jerseyId} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w + 20 }}>
              <div style={{ display: "flex", position: "relative", width: w, height: w }}>
                <Shirt image={images[g.jerseyId]} x={0} y={0} w={w} />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  width: w - 20,
                  height: first ? 76 : 60,
                  border: `5px solid ${CHALK2}`,
                  borderBottom: "0px solid transparent",
                  fontSize: 36,
                  fontWeight: 700,
                  color: first ? GOLD : WHITE,
                  whiteSpace: "nowrap",
                }}
              >
                {single ? t("Recap.final.firstPiece") : `${rank(g.jerseyId)}. ${g.season}`}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ position: "absolute", left: SIDE, top: 960, width: INNER, display: "flex", flexDirection: "column", gap: 8 }}>
        {rows(props).map((row) => (
          <SheetLine key={row.k} row={fitRow(row)} />
        ))}
      </div>

      <div style={{ position: "absolute", left: SIDE, top: 1470, width: INNER, height: 0, borderTop: `5px dashed ${CHALK2}` }} />
      <div style={{ position: "absolute", left: SIDE, top: 1495, width: INNER, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontFamily: "Anton", fontSize: 64 }}>LE VESTIAIRE</span>
          <span style={{ fontSize: 38, fontWeight: 500, color: GOLD }}>le-vestiaire-foot.fr</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={props.qrDataUri} width={150} height={150} alt="" />
      </div>
    </div>
  );
}
