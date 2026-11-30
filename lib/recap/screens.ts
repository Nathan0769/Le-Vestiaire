import type { RecapKind, RecapScreen } from "@/types/recap";
import { MAX_GEMS, MIN_ADDED_FOR_COMPARISON, MIN_TOTAL_FOR_PORTRAIT } from "./config";
import type { RecapJersey } from "./types";

/** Seule source des conditions d'affichage. Spec, section 5. */

type Screen<T extends RecapScreen["type"]> = Extract<RecapScreen, { type: T }>;
type Content<T extends RecapScreen["type"]> = Omit<Screen<T>, "type">;

export interface RecapFacts {
  kind: RecapKind;
  /** Taille de la collection. */
  total: number;
  /** Maillots ajoutés en 2026. */
  added: number;
  introJersey: RecapJersey;
  countJerseys: RecapJersey[];
  beatsPercent: number | null;
  club: Content<"club"> | null;
  era: Content<"era"> | null;
  /** Maillots différents éligibles, le mieux coté d'abord. */
  gems: RecapJersey[];
  /** Rend l'ordre des choix stable pour un membre, et différent d'un membre à l'autre. */
  quizSeed: string;
  value: { total: number; valuedCount: number } | null;
  profile: Content<"profile"> | null;
  player: Content<"player"> | null;
  wish: RecapJersey | null;
  month: { month: number; count: number } | null;
  tour: { clubs: number; leagues: number };
  /** Mois d'ajout du maillot, pour une collection d'un seul maillot. */
  singleAddedMonth: number | null;
}

/** FNV-1a suivi d'un mélange final : des graines proches donnent des ordres différents. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function quizChoices(gems: RecapJersey[], seed: string): RecapJersey[] | null {
  if (gems.length < MAX_GEMS) return null;
  return gems
    .slice(0, MAX_GEMS)
    .map((jersey) => ({ jersey, order: hash(`${seed}:${jersey.jerseyId}`) }))
    .sort((a, b) => a.order - b.order)
    .map(({ jersey }) => jersey);
}

export function buildScreens(facts: RecapFacts): RecapScreen[] {
  const { kind, total, added } = facts;
  if (total === 0) return [];

  const isSeason = kind === "SEASON";
  const hasPortrait = total >= MIN_TOTAL_FOR_PORTRAIT;
  const hasEnoughAdded = isSeason && added >= MIN_ADDED_FOR_COMPARISON;

  const count = isSeason ? added : total;
  const beatsPercent = hasEnoughAdded ? facts.beatsPercent : null;
  const club = hasPortrait && facts.club && facts.club.count >= 2 ? facts.club : null;
  const era = total >= 2 && facts.era && facts.era.years >= 2 ? facts.era : null;
  const gems = total >= 2 ? facts.gems.slice(0, MAX_GEMS) : [];
  const value = facts.value && facts.value.valuedCount > 0 ? facts.value : null;
  const profile = hasPortrait ? facts.profile : null;
  const player = facts.player && facts.player.count >= 2 ? facts.player : null;

  const screens: RecapScreen[] = [
    { type: "intro", jersey: facts.introJersey },
    { type: "count", count, beatsPercent, jerseys: facts.countJerseys },
  ];
  if (club) screens.push({ type: "club", ...club });
  if (era) screens.push({ type: "era", ...era });
  if (gems.length >= 2) {
    screens.push({ type: "gem", jersey: gems[0], choices: quizChoices(gems, facts.quizSeed) });
  }
  if (value) screens.push({ type: "value", ...value, totalCount: total });
  if (profile) screens.push({ type: "profile", ...profile });
  if (player) screens.push({ type: "player", ...player });
  if (facts.wish) screens.push({ type: "wish", jersey: facts.wish });

  // L'envie n'entre jamais dans la carte finale : elle est partagée.
  screens.push({
    type: "final",
    count,
    beatsPercent,
    gems,
    club: club && { name: club.name, count: club.count, sharePercent: club.sharePercent },
    profile: profile && { key: profile.key, oneIn: profile.oneIn },
    player,
    era: era && { years: era.years, firstYear: era.oldest.year, lastYear: era.newest.year },
    month: hasEnoughAdded ? facts.month : null,
    tour: hasPortrait ? facts.tour : null,
    single:
      total === 1
        ? { jersey: facts.introJersey, addedMonth: isSeason ? facts.singleAddedMonth : null }
        : null,
    value: value?.total ?? null,
  });
  return screens;
}
