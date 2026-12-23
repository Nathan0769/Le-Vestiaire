import type { Goal } from "@prisma/client";
import type { CatalogData } from "@/lib/goals/catalog-availability";
import { BIG5_LEAGUE_IDS } from "@/lib/goals/champions-big5";
import { FIFA_MEMBERS } from "@/lib/goals/fifa-members";
import type { CollectionEntry, CustomSlotInput, CustomSlotView, GoalSummary, SlotState, SlotView } from "@/lib/goals/progress";

/**
 * Forme des réponses objectifs (web et iOS, contrats `goals*.json`).
 * Un maillot n'y porte que des champs du catalogue et l'id de l'exemplaire, déjà servi par
 * la collection publique : jamais prix, notes, version ni date d'achat.
 */

export interface JerseyRef {
  userJerseyId: string | null;
  jerseyId: string;
  name: string;
  slug: string | null;
  imageUrl: string | null;
  season: string;
  type: string;
  clubId: string;
  leagueId: string | null;
}

export interface ClubRef {
  id: string;
  name: string;
  logoUrl: string;
  leagueId: string;
}

export interface GoalCardDTO {
  id: string;
  kind: Goal["kind"];
  title: string;
  club: ClubRef | null;
  isPublic: boolean;
  readOnly: boolean;
  createdAt: Date;
  filled: number;
  total: number;
  lastAdvancedAt: Date | null;
  recent: JerseyRef[];
}

export interface GoalSlotDTO {
  key: string;
  slotId: string | null;
  group: string | null;
  label: string;
  season: string | null;
  state: SlotState;
  badge: boolean;
  others: number;
  club: ClubRef | null;
  jersey: JerseyRef | null;
  /** Maillot proposé pour la wishlist (case vide) ou visé (case libre). */
  suggestedJersey: JerseyRef | null;
}

export interface GoalGroupDTO {
  id: string;
  label: string;
  filled: number;
  total: number;
}

export interface GoalDetailDTO extends GoalCardDTO {
  groups: GoalGroupDTO[];
  slots: GoalSlotDTO[];
}

export type TitleKind = "CHAMPIONS_BIG5" | "FIFA_NATIONS" | "CLUB_SINCE_2000";

export interface SerializeContext {
  title: (kind: TitleKind, values?: { club: string }) => string;
  readOnly: boolean;
  catalog: CatalogData;
  /** Maillots du catalogue proposés ou visés, par id (détail seulement). */
  jerseys?: Map<string, JerseyRef>;
  /** Maillot proposé pour une case vide : clé `${clubId}:${season}`. */
  suggestions?: Map<string, JerseyRef>;
}

interface ComputedLike {
  goal: Goal & { slots: CustomSlotInput[] };
  slots: SlotView[];
  summary: GoalSummary;
}

const LEAGUE_LABELS: Record<(typeof BIG5_LEAGUE_IDS)[number], string> = {
  "premier-league": "Premier League",
  "la-liga": "LaLiga",
  bundesliga: "Bundesliga",
  "serie-a": "Serie A",
  "ligue-1": "Ligue 1",
};
const CONFEDERATIONS = [...new Set(FIFA_MEMBERS.map((m) => m.confederation))];
const FIFA_NAME = new Map(FIFA_MEMBERS.map((m) => [m.code, m.name]));

export function jerseyRef(e: CollectionEntry): JerseyRef {
  return {
    userJerseyId: e.userJerseyId,
    jerseyId: e.jerseyId,
    name: e.name ?? "",
    slug: e.slug ?? null,
    imageUrl: e.imageUrl,
    season: e.season,
    type: e.type,
    clubId: e.clubId,
    leagueId: e.leagueId ?? null,
  };
}

function clubRef(catalog: CatalogData, clubId: string | null): ClubRef | null {
  const c = clubId ? catalog.clubs.get(clubId) : undefined;
  return c && clubId ? { id: clubId, ...c } : null;
}

function goalTitle(goal: Goal, ctx: SerializeContext): string {
  if (goal.kind === "CUSTOM") return goal.title ?? "";
  if (goal.kind === "CLUB_SINCE_2000") {
    return ctx.title("CLUB_SINCE_2000", { club: clubRef(ctx.catalog, goal.clubId)?.name ?? "" });
  }
  return ctx.title(goal.kind);
}

function slotLabel(kind: Goal["kind"], s: SlotView, ctx: SerializeContext): string {
  if (kind === "CUSTOM") return (s as CustomSlotView).label;
  if (kind === "CLUB_SINCE_2000") return s.season ?? "";
  const club = clubRef(ctx.catalog, s.clubId)?.name;
  if (kind === "FIFA_NATIONS") return club ?? FIFA_NAME.get(s.key) ?? s.key;
  return club ?? s.clubId ?? "";
}

function suggestion(kind: Goal["kind"], s: SlotView, ctx: SerializeContext): JerseyRef | null {
  if (kind === "CUSTOM") {
    const target = (s as CustomSlotView).targetJerseyId;
    return target ? ctx.jerseys?.get(target) ?? null : null;
  }
  if (s.state !== "empty" || !s.clubId || !s.season) return null;
  return ctx.suggestions?.get(`${s.clubId}:${s.season}`) ?? null;
}

function groupsOf(kind: Goal["kind"], slots: SlotView[]): GoalGroupDTO[] {
  const ids: string[] =
    kind === "CHAMPIONS_BIG5" ? [...BIG5_LEAGUE_IDS] : kind === "FIFA_NATIONS" ? CONFEDERATIONS : [];
  return ids.map((id) => {
    const mine = slots.filter((s) => s.group === id);
    return {
      id,
      label: kind === "CHAMPIONS_BIG5" ? LEAGUE_LABELS[id as keyof typeof LEAGUE_LABELS] : id,
      filled: mine.filter((s) => s.state === "filled").length,
      total: mine.length,
    };
  });
}

export function serializeGoal(c: ComputedLike, ctx: SerializeContext): GoalCardDTO;
export function serializeGoal(c: ComputedLike, ctx: SerializeContext, opts: { detail: true }): GoalDetailDTO;
export function serializeGoal(c: ComputedLike, ctx: SerializeContext, opts?: { detail: true }): GoalCardDTO | GoalDetailDTO {
  const { goal, slots, summary } = c;
  const card: GoalCardDTO = {
    id: goal.id,
    kind: goal.kind,
    title: goalTitle(goal, ctx),
    club: goal.kind === "CLUB_SINCE_2000" ? clubRef(ctx.catalog, goal.clubId) : null,
    isPublic: goal.isPublic,
    readOnly: ctx.readOnly,
    createdAt: goal.createdAt,
    filled: summary.filled,
    total: summary.total,
    lastAdvancedAt: summary.lastAdvancedAt,
    recent: summary.recent.map(jerseyRef),
  };
  if (!opts?.detail) return card;

  return {
    ...card,
    groups: groupsOf(goal.kind, slots),
    slots: slots.map((s) => ({
      key: s.key,
      slotId: goal.kind === "CUSTOM" ? (s as CustomSlotView).slotId : null,
      group: s.group,
      label: slotLabel(goal.kind, s, ctx),
      season: goal.kind === "FIFA_NATIONS" || goal.kind === "CUSTOM" ? null : s.season,
      state: s.state,
      badge: s.badge,
      others: s.others,
      club: goal.kind === "CUSTOM" ? null : clubRef(ctx.catalog, s.clubId),
      jersey: s.displayed ? jerseyRef(s.displayed) : null,
      suggestedJersey: suggestion(goal.kind, s, ctx),
    })),
  };
}
