"use client";

import { useLocale } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RecapResponse } from "@/types/recap";

const API = "/api/recap/2026";
const QUERY_KEY = ["recap", 2026];

export type RecapShare = NonNullable<RecapResponse["share"]>;
export type RecapShareSettings = { showUsername: boolean; showPlayer: boolean };

export class RecapRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null
  ) {
    super(`Récap : réponse ${status}`);
  }
}

/** La langue de la page, pas celle du navigateur : les textes des images et le lien en dépendent. */
async function request(path: string, locale: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { ...init.headers, "Accept-Language": locale } });
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as { code?: string } | null;
  throw new RecapRequestError(response.status, body?.code ?? null);
}

/** Image 1080 x 1920 d'un écran, rendue par le serveur sans les données masquées. */
export async function fetchRecapImage(
  input: RecapShareSettings & { screen: string; locale: string; signal: AbortSignal }
): Promise<Blob> {
  const params = new URLSearchParams({
    screen: input.screen,
    showUsername: String(input.showUsername),
    showPlayer: String(input.showPlayer),
  });
  return (await request(`/image?${params}`, input.locale, { signal: input.signal })).blob();
}

/** Récap du membre connecté, et son lien public. */
export function useRecap() {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const query = useQuery<RecapResponse, RecapRequestError>({
    queryKey: QUERY_KEY,
    queryFn: async () => (await request("", locale)).json(),
    retry: false,
    // Relu à chaque visite de la page, jamais pendant la lecture.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const setShare = (share: RecapShare | null) =>
    queryClient.setQueryData<RecapResponse>(QUERY_KEY, (current) => current && { ...current, share });

  const saveShare = useMutation<RecapShare, RecapRequestError, RecapShareSettings>({
    mutationFn: async ({ showUsername, showPlayer }) => {
      const response = await request("/share", locale, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showUsername, showPlayer }),
      });
      return ((await response.json()) as { share: RecapShare }).share;
    },
    onSuccess: setShare,
  });
  const revokeShare = useMutation<void, RecapRequestError, void>({
    mutationFn: async () => {
      await request("/share", locale, { method: "DELETE" });
    },
    onSuccess: () => setShare(null),
  });
  return { ...query, saveShare, revokeShare };
}
