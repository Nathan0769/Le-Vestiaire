"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";

export interface CatalogJersey {
  id: string;
  name: string;
  season: string;
  type: string;
  imageUrl: string | null;
  club: { name: string };
}

interface JerseysPage {
  jerseys: CatalogJersey[];
  pagination: { total: number; page: number; hasMore: boolean };
}

const PAGE_SIZE = 20;
export const JERSEY_SEARCH_MIN_LENGTH = 2;

/**
 * Recherche catalogue du choix d'un maillot (saisons récentes d'abord).
 * Pause de 300 ms pendant la frappe ; l'appel d'un texte dépassé est annulé
 * (signal de TanStack Query) et sa réponse n'est jamais affichée : un seul
 * appel utile à la fois vers /api/jerseys.
 */
export function useJerseySearch(query: string, enabled: boolean) {
  const debounced = useDebounce(query.trim(), 300);
  const active = enabled && debounced.length >= JERSEY_SEARCH_MIN_LENGTH;

  const result = useInfiniteQuery({
    queryKey: ["goals", "jersey-search", debounced],
    enabled: active,
    initialPageParam: 1,
    staleTime: 60 * 1000,
    queryFn: async ({ pageParam, signal }): Promise<JerseysPage> => {
      const params = new URLSearchParams({ search: debounced, sort: "recent", limit: String(PAGE_SIZE), page: String(pageParam) });
      const res = await fetch(`/api/jerseys?${params}`, { signal });
      if (!res.ok) throw new Error("jersey-search");
      return res.json();
    },
    getNextPageParam: (last) => (last.pagination.hasMore ? last.pagination.page + 1 : undefined),
  });

  return {
    active,
    /** Le texte tapé n'est pas encore celui cherché (pause en cours). */
    pending: query.trim() !== debounced,
    jerseys: result.data?.pages.flatMap((p) => p.jerseys) ?? [],
    total: result.data?.pages[0]?.pagination.total ?? 0,
    isLoading: result.isFetching && !result.isFetchingNextPage,
    isError: result.isError,
    hasMore: result.hasNextPage,
    loadMore: () => result.fetchNextPage(),
    isLoadingMore: result.isFetchingNextPage,
  };
}
