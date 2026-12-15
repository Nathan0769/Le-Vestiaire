import type { RecapJersey } from "./types";
import type { RecapKind, RecapScreen } from "@/types/recap";
import { RECAP_YEAR } from "./window";

/** Textes de la feuille de match, communs au site et aux images. Jamais l'envie, jamais un montant. */

export type Translate = (key: string, values?: Record<string, string | number>) => string;
export type FinalScreen = Extract<RecapScreen, { type: "final" }>;
export type SheetRow = { label: string; value: string; detail: string };

const MAX_ROWS = 6;

function monthName(locale: string, month: number): string {
  const name = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(Date.UTC(2026, month - 1, 15));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function jerseyTypeLabel(t: Translate, type: string): string {
  try {
    return t(`JerseyType.${type}`);
  } catch {
    return "";
  }
}

/** « Olympique Lyonnais Extérieur 2010-11 », dans la langue du lecteur. */
export function jerseyLabel(t: Translate, jersey: RecapJersey): string {
  return [jersey.clubName, jerseyTypeLabel(t, jersey.type), jersey.season].filter(Boolean).join(" ");
}

/** Le nombre d'abord, puis au plus 5 lignes. */
export function sheetRows(input: { screen: FinalScreen; kind: RecapKind; t: Translate; locale: string }): SheetRow[] {
  const { screen: s, kind, t, locale } = input;
  if (s.single) {
    const { jersey, addedMonth } = s.single;
    const rows = [
      { label: t("Recap.final.firstJersey"), value: jersey.clubName, detail: "" },
      { label: t("Recap.final.jerseySeason"), value: jersey.season, detail: jerseyTypeLabel(t, jersey.type) },
    ];
    if (addedMonth) rows.push({ label: t("Recap.final.addedIn"), value: monthName(locale, addedMonth), detail: String(RECAP_YEAR) });
    return rows;
  }
  const rows: SheetRow[] = [
    {
      label: t(kind === "LOCKER" ? "Recap.final.lockerCountLabel" : "Recap.final.countLabel"),
      value: String(s.count),
      detail: s.topPercent === null || kind === "LOCKER" ? "" : t("Recap.match.final.top", { percent: s.topPercent }),
    },
  ];
  if (s.club) rows.push({ label: t("Recap.final.club"), value: s.club.name, detail: t("Recap.screens.club.share", { percent: s.club.sharePercent }) });
  if (s.profile) rows.push({ label: t("Recap.final.profile"), value: t(`Recap.profiles.${s.profile.key}.title`), detail: t(`Recap.match.positions.${s.profile.key}`) });
  if (s.player) {
    const { name, number, count } = s.player;
    // « 4 maillots », même libellé que le mois record : le « × » d'Anton est trop petit pour se lire.
    rows.push({ label: t("Recap.final.player"), value: number === null ? name : `${name} ${number}`, detail: t("Recap.final.monthSub", { count }) });
  }
  if (s.era) rows.push({ label: t("Recap.final.era"), value: t("Recap.final.eraValue", { years: s.era.years }), detail: `${s.era.firstYear}-${s.era.lastYear}` });
  if (s.month) rows.push({ label: t("Recap.final.month"), value: monthName(locale, s.month.month), detail: t("Recap.final.monthSub", { count: s.month.count }) });
  if (s.tour) rows.push({ label: t("Recap.final.tour"), value: t("Recap.final.tourClubs", { count: s.tour.clubs }), detail: t("Recap.final.tourLeagues", { count: s.tour.leagues }) });
  return rows.slice(0, MAX_ROWS);
}
