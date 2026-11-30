import type { Locale } from "@/i18n/locales";
import { SITE_URL } from "@/lib/site-entity";
import type { RecapData, RecapResponse, RecapScreen } from "@/types/recap";
import { RECAP_CLOSES_AT, RECAP_OPENS_AT, RECAP_YEAR, recapPhase } from "./window";

export interface RecapShareRow {
  id: string;
  showUsername: boolean;
  showValue: boolean;
  showPlayer: boolean;
  revokedAt: Date | null;
}

export function recapShareUrl(id: string, locale: Locale): string {
  return `${SITE_URL}/${locale}/bilan/${RECAP_YEAR}/${id}`;
}

/** Montant figé en EUR, affiché dans la devise du membre au taux figé. */
export function convertScreen(screen: RecapScreen, rateToEur: number): RecapScreen {
  const convert = (eur: number) => Math.round((eur / rateToEur) * 100) / 100;
  if (screen.type === "value") return { ...screen, total: convert(screen.total) };
  if (screen.type === "final" && screen.value !== null) {
    return { ...screen, value: convert(screen.value) };
  }
  return screen;
}

/** Réponse de `GET /api/recap/2026` (contrat iOS `recap`). Champs choisis un par un. */
export function toRecapResponse(input: {
  now: Date;
  locale: Locale;
  username: string;
  isSupporter: boolean;
  data: RecapData | null;
  share: RecapShareRow | null;
}): RecapResponse {
  const { data, share } = input;
  return {
    phase: recapPhase(input.now),
    opensAt: RECAP_OPENS_AT.toISOString(),
    closesAt: RECAP_CLOSES_AT.toISOString(),
    isSupporter: input.isSupporter,
    recap: data && {
      year: RECAP_YEAR,
      kind: data.kind,
      username: input.username,
      currency: data.money.currency,
      screens: data.screens.map((screen) => convertScreen(screen, data.money.rateToEur)),
    },
    share:
      share && !share.revokedAt
        ? {
            id: share.id,
            url: recapShareUrl(share.id, input.locale),
            showUsername: share.showUsername,
            showValue: share.showValue,
            showPlayer: share.showPlayer,
          }
        : null,
  };
}
