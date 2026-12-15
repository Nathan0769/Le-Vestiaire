import { ImageResponse } from "next/og";
import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { loadOgFonts } from "@/lib/og/fonts";
import type { PublicRecap } from "../public";
import { sheetRows, type Translate } from "../sheet";
import { fitText } from "../text-size";
import { RECAP_YEAR } from "../window";
import { CHALK, CHALK2, MUTED } from "./match-parts";
import { jerseysOf, loadImages } from "./render";
import { GOLD, NIGHT, WHITE } from "./screen-image";

// Aperçu d'un lien partagé (1200 x 630) : titre, podium, trois premières lignes de la feuille de match.
// Ne reçoit que la vue publique : une donnée masquée n'arrive jamais ici.

const WIDTH = 1200;
const HEIGHT = 630;
const SIDE = 64;
const LEFT = 560;
const MAX_ROWS = 3;

export async function renderLinkImage({ recap, locale, headers }: {
  recap: PublicRecap;
  locale: Locale;
  headers: Record<string, string>;
}): Promise<ImageResponse> {
  const sheet = recap.screens.find((s) => s.type === "final");
  if (!sheet) throw new Error("Récap sans feuille de match");
  const messages = (await import(`@/messages/${locale}.json`)).default;
  const translate = createTranslator({ locale, messages });
  const t: Translate = (key, values) => translate(key as never, values as never);
  const images = await loadImages(jerseysOf(sheet));

  const gems = (sheet.single ? [sheet.single.jersey] : sheet.gems).filter((g) => images[g.jerseyId]);
  const podium = gems.length === 3 ? [gems[1], gems[0], gems[2]] : gems;
  const isSeason = recap.kind === "SEASON";
  const title = t(isSeason ? "Recap.screens.intro.season" : "Recap.screens.intro.locker").toUpperCase();
  const fitted = fitText(isSeason ? `${title} ${RECAP_YEAR}` : title, { font: "anton", width: LEFT, sizes: [84, 76, 68, 60], maxLines: 2 });
  const rows = sheetRows({ screen: sheet, kind: recap.kind, t, locale }).slice(0, MAX_ROWS).map((row) => ({
    ...row,
    value: fitText(row.value.toUpperCase(), { font: "anton", width: LEFT, sizes: [44, 38, 32], maxLines: 1 }),
  }));

  return new ImageResponse(
    (
      <div style={{ width: WIDTH, height: HEIGHT, display: "flex", position: "relative", backgroundColor: NIGHT, color: WHITE, fontFamily: "Archivo" }}>
        <div style={{ position: "absolute", left: 700, top: 85, width: 420, height: 420, borderRadius: 210, border: `4px solid ${CHALK}`, display: "flex" }} />
        <div style={{ position: "absolute", left: SIDE, top: 48, width: LEFT, height: HEIGHT - 96, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {fitted.lines.map((line, i) => (
              <span key={i} style={{ fontFamily: "Anton", fontSize: fitted.size, lineHeight: 1.12, color: i === 0 ? WHITE : GOLD, whiteSpace: "nowrap" }}>{line}</span>
            ))}
            {recap.username && <span style={{ fontSize: 32, fontWeight: 500, color: GOLD, marginTop: 6 }}>@{recap.username}</span>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {rows.map((row) => (
              <div key={row.label} style={{ display: "flex", flexDirection: "column", borderTop: `3px dashed ${CHALK2}`, paddingTop: 6 }}>
                <span style={{ fontSize: 24, fontWeight: 500, color: MUTED }}>{row.label}</span>
                <span style={{ fontFamily: "Anton", fontSize: row.value.size, lineHeight: 1.15, whiteSpace: "nowrap" }}>{row.value.lines[0] ?? ""}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ position: "absolute", left: 650, top: 95, width: 520, height: 400, display: "flex", justifyContent: "center", alignItems: "center" }}>
          {podium.map((jersey) => {
            const size = podium.length === 1 ? 400 : jersey === gems[0] ? 240 : 135;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={jersey.jerseyId} src={images[jersey.jerseyId].src} width={size} height={size} alt="" style={{ objectFit: "contain" }} />
            );
          })}
        </div>
        <span style={{ position: "absolute", left: 650, top: 545, width: 520, display: "flex", justifyContent: "center", fontSize: 30, fontWeight: 700, color: GOLD }}>le-vestiaire-foot.fr</span>
      </div>
    ),
    { width: WIDTH, height: HEIGHT, fonts: await loadOgFonts(), headers }
  );
}
