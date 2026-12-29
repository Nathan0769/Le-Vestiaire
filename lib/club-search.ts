import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  normalizeSearchText,
  SEARCH_ACCENTS_FROM,
  SEARCH_ACCENTS_TO,
  SEARCH_STRIP_PATTERN,
} from "@/lib/search-text";

const normalized = (column: Prisma.Sql) =>
  Prisma.sql`regexp_replace(translate(lower(${column}), ${SEARCH_ACCENTS_FROM}, ${SEARCH_ACCENTS_TO}), ${SEARCH_STRIP_PATTERN}, '', 'g')`;

/**
 * Ids des clubs dont le nom (ou nom court) contient la recherche, sans tenir
 * compte des accents ni de la ponctuation : "nimes" trouve "Nîmes Olympique".
 * Normalisation faite en SQL : acceptable sur la table clubs (petite), pas sur
 * jerseys (56 000 lignes, ~600 ms).
 */
export async function findClubIdsBySearch(
  query: string,
  options: { country?: string; limit?: number } = {},
): Promise<string[]> {
  const needle = normalizeSearchText(query);
  if (!needle) return [];

  const pattern = `%${needle}%`;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT c.id
    FROM clubs c
    JOIN leagues l ON l.id = c."leagueId"
    WHERE (${normalized(Prisma.sql`c.name`)} LIKE ${pattern}
        OR ${normalized(Prisma.sql`c."shortName"`)} LIKE ${pattern})
      ${options.country ? Prisma.sql`AND l.country = ${options.country}` : Prisma.empty}
    ORDER BY c.name ASC
    ${options.limit ? Prisma.sql`LIMIT ${options.limit}` : Prisma.empty}
  `;
  return rows.map((r) => r.id);
}

/**
 * Clubs de chaque mot d'une recherche, en une seule requête quel que soit le
 * nombre de mots (pool de connexions : jamais une requête par mot).
 * `result[i]` = ids des clubs dont le nom ou le nom court contient `terms[i]`,
 * accents et ponctuation ignorés.
 */
export async function findClubIdsByTokens(terms: string[]): Promise<string[][]> {
  const patterns = terms.map((t) => normalizeSearchText(t));
  const result: string[][] = terms.map(() => []);
  const asked = patterns.map((p, i) => ({ p, i })).filter(({ p }) => p.length > 0);
  if (asked.length === 0) return result;

  // Noms normalisés une seule fois par club (MATERIALIZED), puis comparés à chaque mot :
  // sans cela Postgres refait translate/regexp pour chaque couple club × mot.
  const rows = await prisma.$queryRaw<{ id: string; idx: number }[]>`
    WITH c AS MATERIALIZED (
      SELECT id, name, ${normalized(Prisma.sql`name`)} AS n, ${normalized(Prisma.sql`"shortName"`)} AS s
      FROM clubs
    )
    SELECT c.id, (t.idx - 1)::int AS idx
    FROM c
    CROSS JOIN unnest(${asked.map(({ p }) => `%${p}%`)}::text[]) WITH ORDINALITY AS t(pattern, idx)
    WHERE c.n LIKE t.pattern OR c.s LIKE t.pattern
    ORDER BY c.name ASC
  `;
  for (const r of rows) result[asked[r.idx].i].push(r.id);
  return result;
}
