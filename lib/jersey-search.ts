import type { JerseyType, Prisma } from "@prisma/client";
import { normalizeSearchText } from "@/lib/search-text";

/**
 * Recherche de maillots en plusieurs mots : « lyon 2008 domicile ».
 * Chaque mot doit trouver le club, la saison, le type ou le nom du maillot.
 * Seule source pour la route `GET /api/jerseys` et le filtre local de la
 * collection ; l'iOS rejoue les mêmes cas (`contracts/fixtures/jersey-search-cases.json`).
 */

export const MAX_SEARCH_LENGTH = 80;
export const MAX_SEARCH_TOKENS = 5;

const STOP_WORDS = new Set(["maillot", "maillots", "jersey", "shirt", "kit", "de", "du", "la", "le", "les", "des", "the"]);

/** Mots (sans accents) qui désignent un type, en français et en anglais. */
const TYPE_WORDS: Record<string, JerseyType> = {
  domicile: "HOME",
  home: "HOME",
  exterieur: "AWAY",
  away: "AWAY",
  third: "THIRD",
  troisieme: "THIRD",
  fourth: "FOURTH",
  quatrieme: "FOURTH",
  gardien: "GOALKEEPER",
  goalkeeper: "GOALKEEPER",
  gk: "GOALKEEPER",
  special: "SPECIAL",
  speciale: "SPECIAL",
  halloween: "HALLOWEEN",
  anniversaire: "ANNIVERSARY",
  anniversary: "ANNIVERSARY",
  centenaire: "CENTENAIRE",
  centenary: "CENTENAIRE",
  oktoberfest: "OKTOBERFEST",
  humanrace: "HUMANRACE",
  oneplanet: "ONE_PLANET",
  octobrerose: "OCTOBRE_ROSE",
  antiracisme: "ANTI_RACISME",
  hommage: "HOMMAGE",
  tribute: "HOMMAGE",
  retro: "RETRO",
  nouvelanchinois: "NOUVEL_AN_CHINOIS",
  offwhite: "OFF_WHITE",
  koche: "KOCHE",
  champion: "CHAMPION",
};

/** À partir de 3 lettres, un mot qui commence un mot de type le désigne (frappe en cours). */
const TYPE_PREFIX_MIN = 3;

export interface SearchToken {
  /** Le mot en minuscules, accents gardés (comparé au nom du maillot en base). */
  raw: string;
  /** Sans accents ni ponctuation. */
  norm: string;
  types: JerseyType[];
}

export interface ParsedJerseySearch {
  /** Texte tapé, nettoyé et tronqué : sert au repli quand aucun mot n'est gardé. */
  text: string;
  tokens: SearchToken[];
}

function typesOf(norm: string): JerseyType[] {
  const found = new Set<JerseyType>();
  for (const [word, type] of Object.entries(TYPE_WORDS)) {
    if (word === norm || (norm.length >= TYPE_PREFIX_MIN && word.startsWith(norm))) found.add(type);
  }
  return [...found];
}

export function parseJerseySearch(query: string): ParsedJerseySearch {
  const text = query.trim().replace(/\s+/g, " ").slice(0, MAX_SEARCH_LENGTH).trim();
  const tokens: SearchToken[] = [];
  const seen = new Set<string>();
  for (const word of text.toLowerCase().split(" ")) {
    const norm = normalizeSearchText(word);
    if (norm.length < 2 || STOP_WORDS.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    tokens.push({ raw: word, norm, types: typesOf(norm) });
    if (tokens.length === MAX_SEARCH_TOKENS) break;
  }
  return { text, tokens };
}

const hasDigit = (s: string) => /\d/.test(s);
const seasonForm = (raw: string) => raw.replace(/\//g, "-");

/** Termes dont il faut les clubs, dans l'ordre attendu par `jerseySearchWhere`. */
export function clubLookupTerms(parsed: ParsedJerseySearch): string[] {
  if (parsed.tokens.length > 0) return parsed.tokens.map((t) => t.raw);
  return parsed.text ? [parsed.text] : [];
}

/**
 * Filtre Prisma de la recherche. `clubIds[i]` = clubs trouvés pour
 * `clubLookupTerms(parsed)[i]`.
 */
export function jerseySearchWhere(parsed: ParsedJerseySearch, clubIds: string[][]): Prisma.JerseyWhereInput {
  if (parsed.tokens.length === 0) {
    if (!parsed.text) return {};
    const ids = clubIds[0] ?? [];
    return {
      OR: [
        { name: { contains: parsed.text, mode: "insensitive" } },
        ...(ids.length > 0 ? [{ clubId: { in: ids } }] : []),
      ],
    };
  }
  return {
    AND: parsed.tokens.map((t, i) => {
      const ids = clubIds[i] ?? [];
      const or: Prisma.JerseyWhereInput[] = [{ name: { contains: t.raw, mode: "insensitive" } }];
      if (hasDigit(t.raw)) or.push({ season: { contains: seasonForm(t.raw) } });
      if (ids.length > 0) or.push({ clubId: { in: ids } });
      if (t.types.length > 0) or.push({ type: { in: t.types } });
      return { OR: or };
    }),
  };
}

export interface SearchableJersey {
  name: string;
  season: string;
  type: string;
  clubName: string;
  clubShortName?: string | null;
}

/** Même règle que `jerseySearchWhere`, en local et tout sans accents (collection du membre). */
export function matchesJerseySearch(item: SearchableJersey, parsed: ParsedJerseySearch): boolean {
  const name = normalizeSearchText(item.name);
  const club = normalizeSearchText(item.clubName);
  const short = normalizeSearchText(item.clubShortName ?? "");
  if (parsed.tokens.length === 0) {
    const needle = normalizeSearchText(parsed.text);
    return !needle || name.includes(needle) || club.includes(needle) || short.includes(needle);
  }
  const season = item.season.toLowerCase();
  return parsed.tokens.every(
    (t) =>
      name.includes(t.norm) ||
      club.includes(t.norm) ||
      short.includes(t.norm) ||
      (hasDigit(t.raw) && season.includes(seasonForm(t.raw))) ||
      t.types.includes(item.type as JerseyType)
  );
}
