import type { Currency } from "@/lib/currency";
import type { RecapData, RecapKind, RecapScreen } from "@/types/recap";
import { convertScreen } from "./response";
import type { RecapJersey } from "./types";
import { RECAP_YEAR } from "./window";

/**
 * Vue publique d'un récap partagé : page, aperçu du membre et image de lien.
 * Chaque champ est recopié un par un. Une donnée ajoutée plus tard au récap
 * reste donc privée tant qu'elle n'est pas ajoutée ici.
 */

export interface RecapVisibility {
  showUsername: boolean;
  showValue: boolean;
  showPlayer: boolean;
}

/** L'envie n'est jamais publique. */
export type PublicRecapScreen = Exclude<RecapScreen, { type: "wish" }>;

export interface PublicRecap {
  year: typeof RECAP_YEAR;
  kind: RecapKind;
  username: string | null;
  /** Null quand la valeur est masquée : la devise donnerait une idée du pays. */
  currency: Currency | null;
  screens: PublicRecapScreen[];
}

const jersey = (j: RecapJersey): RecapJersey => ({
  jerseyId: j.jerseyId,
  name: j.name,
  clubName: j.clubName,
  season: j.season,
  type: j.type,
  imageUrl: j.imageUrl,
  cutoutUrl: j.cutoutUrl,
});

function publicScreen(s: RecapScreen, v: RecapVisibility): PublicRecapScreen | null {
  switch (s.type) {
    case "intro":
      return { type: s.type, jersey: jersey(s.jersey) };
    case "count":
      return {
        type: s.type,
        count: s.count,
        beatsPercent: s.beatsPercent,
        jerseys: s.jerseys.map(jersey),
      };
    case "club":
      return {
        type: s.type,
        clubId: s.clubId,
        name: s.name,
        color: s.color,
        count: s.count,
        sharePercent: s.sharePercent,
        firstYear: s.firstYear,
        lastYear: s.lastYear,
        jerseys: s.jerseys.map(jersey),
      };
    case "era":
      return {
        type: s.type,
        years: s.years,
        oldest: { year: s.oldest.year, jersey: jersey(s.oldest.jersey) },
        newest: { year: s.newest.year, jersey: jersey(s.newest.jersey) },
      };
    case "gem":
      return {
        type: s.type,
        jersey: jersey(s.jersey),
        choices: s.choices && s.choices.map(jersey),
      };
    case "value":
      return v.showValue
        ? { type: s.type, total: s.total, valuedCount: s.valuedCount, totalCount: s.totalCount }
        : null;
    case "profile":
      return { type: s.type, key: s.key, oneIn: s.oneIn, jerseys: s.jerseys.map(jersey) };
    case "player":
      return v.showPlayer ? { type: s.type, name: s.name, number: s.number, count: s.count } : null;
    case "wish":
      return null;
    case "final":
      return {
        type: s.type,
        count: s.count,
        beatsPercent: s.beatsPercent,
        gems: s.gems.map(jersey),
        club: s.club && {
          name: s.club.name,
          count: s.club.count,
          sharePercent: s.club.sharePercent,
        },
        profile: s.profile && { key: s.profile.key, oneIn: s.profile.oneIn },
        player:
          v.showPlayer && s.player
            ? { name: s.player.name, number: s.player.number, count: s.player.count }
            : null,
        era: s.era && { years: s.era.years, firstYear: s.era.firstYear, lastYear: s.era.lastYear },
        month: s.month && { month: s.month.month, count: s.month.count },
        tour: s.tour && { clubs: s.tour.clubs, leagues: s.tour.leagues },
        single: s.single && { jersey: jersey(s.single.jersey), addedMonth: s.single.addedMonth },
        value: v.showValue ? s.value : null,
      };
  }
}

export function toPublicRecap(
  data: RecapData,
  visibility: RecapVisibility,
  username: string
): PublicRecap {
  return {
    year: RECAP_YEAR,
    kind: data.kind,
    username: visibility.showUsername ? username : null,
    currency: visibility.showValue ? data.money.currency : null,
    screens: data.screens.flatMap((screen) => {
      const shown = publicScreen(convertScreen(screen, data.money.rateToEur), visibility);
      return shown ? [shown] : [];
    }),
  };
}
