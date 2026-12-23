import { CHAMPIONS_BIG5 } from "@/lib/goals/champions-big5";
import { FIFA_MEMBERS } from "@/lib/goals/fifa-members";
import { clubGoalSeasons, seasonStartYear } from "@/lib/goals/seasons";

/**
 * Moteur des objectifs de collection : calcule les cases à la lecture, sans base.
 * Spec : docs/specs/2026-12-22-objectifs-collection.md (approche A, rien n'est stocké).
 */

/** Un maillot de la collection du membre, tel que lu par `lib/goals/load.ts`. */
export interface CollectionEntry {
  userJerseyId: string;
  jerseyId: string;
  clubId: string;
  season: string;
  type: string;
  version: string;
  addedAt: Date;
  imageUrl: string | null;
  /** Pour le lien vers la fiche (lus en base, absents des tests du moteur). */
  slug?: string | null;
  leagueId?: string;
  name?: string;
}

/** Ce que le catalogue contient, donnée commune à tous les membres (mise en cache). */
export interface CatalogAvailability {
  /** Saisons présentes au catalogue, par club. Un club absent n'a aucun maillot. */
  clubSeasons: Map<string, Set<string>>;
}

export type SlotState = "filled" | "empty" | "comingSoon";

export interface SlotView {
  key: string;
  /** Ligue (champions), confédération (FIFA) : regroupement de la grille. */
  group: string | null;
  clubId: string | null;
  season: string | null;
  state: SlotState;
  displayed: CollectionEntry | null;
  /** Maillot de la saison du titre (champions seulement). */
  badge: boolean;
  /** Autres maillots qui remplissent aussi la case (« + 2 autres »). */
  others: number;
  /** Le catalogue a un maillot de la saison visée : cible de « Ajouter à la wishlist ». */
  seasonInCatalog: boolean;
}

const REISSUE = "REISSUE";

/**
 * Maillot affiché quand plusieurs remplissent une case : saison visée (hors réédition),
 * sinon domicile, puis le plus récemment ajouté.
 */
function pickDisplayed(candidates: CollectionEntry[], preferredSeason: string | null) {
  const rank = (e: CollectionEntry) =>
    (preferredSeason !== null && e.season === preferredSeason && e.version !== REISSUE ? 2 : 0) + (e.type === "HOME" ? 1 : 0);
  const sorted = [...candidates].sort((a, b) => rank(b) - rank(a) || b.addedAt.getTime() - a.addedAt.getTime());
  return { displayed: sorted[0] ?? null, others: Math.max(0, sorted.length - 1) };
}

function byClub(entries: CollectionEntry[]): Map<string, CollectionEntry[]> {
  const map = new Map<string, CollectionEntry[]>();
  for (const e of entries) {
    const list = map.get(e.clubId);
    if (list) list.push(e);
    else map.set(e.clubId, [e]);
  }
  return map;
}

/** Champions des 5 grands : n'importe quel maillot du club, badge pour la saison du titre. */
export function computeChampionsSlots(entries: CollectionEntry[], catalog: CatalogAvailability): SlotView[] {
  const owned = byClub(entries);
  return CHAMPIONS_BIG5.map((c) => {
    const { displayed, others } = pickDisplayed(owned.get(c.clubId) ?? [], c.season);
    const seasons = catalog.clubSeasons.get(c.clubId);
    const state: SlotState = displayed ? "filled" : seasons && seasons.size > 0 ? "empty" : "comingSoon";
    return {
      key: `${c.leagueId}:${c.season}`,
      group: c.leagueId,
      clubId: c.clubId,
      season: c.season,
      state,
      displayed,
      badge: displayed !== null && displayed.season === c.season && displayed.version !== REISSUE,
      others,
      seasonInCatalog: seasons?.has(c.season) ?? false,
    };
  });
}

/**
 * Tour du monde FIFA : n'importe quel maillot de la sélection, toutes années, rééditions comprises.
 * Seuls les 211 membres comptent (Guadeloupe, Martinique, Îles Mariannes du Nord exclues).
 */
export function computeFifaSlots(entries: CollectionEntry[], catalog: CatalogAvailability): SlotView[] {
  const owned = byClub(entries);
  return FIFA_MEMBERS.map((m) => {
    const { displayed, others } = pickDisplayed(m.clubId ? owned.get(m.clubId) ?? [] : [], null);
    const inCatalog = m.clubId !== null && (catalog.clubSeasons.get(m.clubId)?.size ?? 0) > 0;
    return {
      key: m.code,
      group: m.confederation,
      clubId: m.clubId,
      season: null,
      state: displayed ? "filled" : inCatalog ? "empty" : "comingSoon",
      displayed,
      badge: false,
      others,
      seasonInCatalog: inCatalog,
    };
  });
}

/** Le catalogue du club compte en années (sélections, championnats sur l'année civile). */
function clubUsesYears(seasons: Set<string> | undefined): boolean {
  if (!seasons || seasons.size === 0) return false;
  let years = 0;
  for (const s of seasons) if (/^\d{4}$/.test(s)) years += 1;
  return years * 2 > seasons.size;
}

/**
 * « {club} depuis 2000 » : une case par saison (ou par année) jusqu'à aujourd'hui.
 * Une réédition porte la saison de l'original : elle ne remplit pas la saison.
 * Formats mêlés au catalogue (`2024` et `2024-25`) : comparés par année de début.
 */
export function computeClubSlots(
  entries: CollectionEntry[],
  catalog: CatalogAvailability,
  { clubId, today }: { clubId: string; today: Date }
): SlotView[] {
  const catalogSeasons = catalog.clubSeasons.get(clubId);
  const catalogYears = new Set([...(catalogSeasons ?? [])].map(seasonStartYear));
  const owned = entries.filter((e) => e.clubId === clubId && e.version !== REISSUE);
  return clubGoalSeasons({ yearly: clubUsesYears(catalogSeasons), today }).map((season) => {
    const year = seasonStartYear(season);
    const candidates = owned.filter((e) => seasonStartYear(e.season) === year);
    const { displayed, others } = pickDisplayed(candidates, null);
    const inCatalog = catalogYears.has(year);
    return {
      key: season,
      group: null,
      clubId,
      season,
      state: displayed ? "filled" : inCatalog ? "empty" : "comingSoon",
      displayed,
      badge: false,
      others,
      seasonInCatalog: inCatalog,
    };
  });
}

/** Case d'un objectif libre, telle qu'en base (`GoalSlot`). */
export interface CustomSlotInput {
  id: string;
  label: string;
  position: number;
  jerseyId: string | null;
  userJerseyId: string | null;
}

export interface CustomSlotView extends SlotView {
  slotId: string;
  label: string;
  targetJerseyId: string | null;
}

/**
 * Objectif libre : maillot placé à la main s'il est encore dans la collection, sinon le plus
 * récent maillot égal au maillot visé. Rempli à la lecture, rien n'est écrit.
 */
export function computeCustomSlots(entries: CollectionEntry[], slots: CustomSlotInput[]): CustomSlotView[] {
  const byUserJersey = new Map(entries.map((e) => [e.userJerseyId, e]));
  return [...slots]
    .sort((a, b) => a.position - b.position)
    .map((s) => {
      const placed = s.userJerseyId ? byUserJersey.get(s.userJerseyId) ?? null : null;
      const targeted = s.jerseyId
        ? entries.filter((e) => e.jerseyId === s.jerseyId).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
        : [];
      const displayed = placed ?? targeted[0] ?? null;
      return {
        key: s.id,
        slotId: s.id,
        label: s.label,
        targetJerseyId: s.jerseyId,
        group: null,
        clubId: displayed?.clubId ?? null,
        season: displayed?.season ?? null,
        state: displayed ? "filled" : "empty",
        displayed,
        badge: false,
        others: 0,
        seasonInCatalog: s.jerseyId !== null,
      };
    });
}

export interface GoalSummary {
  filled: number;
  total: number;
  /** Seuil de succès : cases « bientôt au catalogue » exclues (elles restent affichées). */
  achievementTotal: number;
  /** Ajout le plus récent d'un maillot qui remplit une case : ordre « récemment avancés ». */
  lastAdvancedAt: Date | null;
  /** 3 derniers maillots ajoutés parmi ceux qui remplissent une case. */
  recent: CollectionEntry[];
}

export function summarize(slots: SlotView[]): GoalSummary {
  const seen = new Set<string>();
  const shown: CollectionEntry[] = [];
  for (const s of slots) {
    if (s.displayed && !seen.has(s.displayed.userJerseyId)) {
      seen.add(s.displayed.userJerseyId);
      shown.push(s.displayed);
    }
  }
  shown.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
  return {
    filled: slots.filter((s) => s.state === "filled").length,
    total: slots.length,
    achievementTotal: slots.filter((s) => s.state !== "comingSoon").length,
    lastAdvancedAt: shown[0]?.addedAt ?? null,
    recent: shown.slice(0, 3),
  };
}

export type GoalKindValue = "CHAMPIONS_BIG5" | "FIFA_NATIONS" | "CLUB_SINCE_2000" | "CUSTOM";

export interface GoalInput {
  kind: GoalKindValue;
  clubId: string | null;
  slots: CustomSlotInput[];
}

/** Cases d'un objectif, quel que soit son type. */
export function computeGoalSlots(
  goal: GoalInput,
  entries: CollectionEntry[],
  catalog: CatalogAvailability,
  today: Date
): SlotView[] | CustomSlotView[] {
  switch (goal.kind) {
    case "CHAMPIONS_BIG5":
      return computeChampionsSlots(entries, catalog);
    case "FIFA_NATIONS":
      return computeFifaSlots(entries, catalog);
    case "CLUB_SINCE_2000":
      return goal.clubId ? computeClubSlots(entries, catalog, { clubId: goal.clubId, today }) : [];
    case "CUSTOM":
      return computeCustomSlots(entries, goal.slots);
  }
}

/** Clubs dont il faut connaître la disponibilité au catalogue pour ces objectifs. */
export function catalogClubIds(goals: GoalInput[]): string[] {
  const ids = new Set<string>();
  for (const g of goals) {
    if (g.kind === "CHAMPIONS_BIG5") for (const c of CHAMPIONS_BIG5) ids.add(c.clubId);
    if (g.kind === "FIFA_NATIONS") for (const m of FIFA_MEMBERS) if (m.clubId) ids.add(m.clubId);
    if (g.kind === "CLUB_SINCE_2000" && g.clubId) ids.add(g.clubId);
  }
  return [...ids];
}
