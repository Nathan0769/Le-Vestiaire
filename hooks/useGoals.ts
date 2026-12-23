"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import type { GoalCard, GoalDetail } from "@/types/goals";

export const goalsKeys = {
  all: ["goals"] as const,
  mine: (locale: string) => ["goals", "mine", locale] as const,
  detail: (id: string, locale: string) => ["goals", "detail", id, locale] as const,
};

/** Erreur d'une route objectifs : `code` stable (GOAL_FREE_LIMIT...) quand le serveur en donne un. */
export class GoalApiError extends Error {
  constructor(public status: number, public code: string | null, message: string) {
    super(message);
  }
}

async function call<T>(url: string, locale: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    // Langue du site, pas celle du navigateur : titres résolus par le serveur.
    headers: { "Accept-Language": locale, ...(init?.body ? { "Content-Type": "application/json" } : {}) },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new GoalApiError(res.status, body.code ?? null, body.error ?? "Erreur");
  return body as T;
}

// Progression calculée à la lecture : quelques minutes de fraîcheur suffisent, pas de polling.
const STALE = 5 * 60 * 1000;

export function useMyGoals() {
  const locale = useLocale();
  return useQuery({
    queryKey: goalsKeys.mine(locale),
    queryFn: () => call<{ goals: GoalCard[] }>("/api/goals", locale).then((r) => r.goals),
    staleTime: STALE,
  });
}

export function useGoal(id: string) {
  const locale = useLocale();
  return useQuery({
    queryKey: goalsKeys.detail(id, locale),
    queryFn: () => call<{ goal: GoalDetail }>(`/api/goals/${id}`, locale).then((r) => r.goal),
    staleTime: STALE,
  });
}

/** Toute écriture recharge les objectifs (liste et détails). */
function useGoalMutation<V, R = unknown>(fn: (vars: V, locale: string) => Promise<R>) {
  const locale = useLocale();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => fn(vars, locale),
    onSuccess: () => qc.invalidateQueries({ queryKey: goalsKeys.all }),
  });
}

export type CreateGoalInput =
  | { kind: "CHAMPIONS_BIG5" | "FIFA_NATIONS" }
  | { kind: "CLUB_SINCE_2000"; clubId: string }
  | { kind: "CUSTOM"; title: string };

export const useCreateGoal = () =>
  useGoalMutation((input: CreateGoalInput, locale) =>
    call<{ id: string }>("/api/goals", locale, { method: "POST", body: JSON.stringify(input) })
  );

export const useUpdateGoal = (id: string) =>
  useGoalMutation((patch: { title?: string; isPublic?: boolean }, locale) =>
    call(`/api/goals/${id}`, locale, { method: "PATCH", body: JSON.stringify(patch) })
  );

export const useDeleteGoal = (id: string) =>
  useGoalMutation((_: void, locale) => call(`/api/goals/${id}`, locale, { method: "DELETE" }));

export interface SlotInput {
  label?: string;
  jerseyId?: string | null;
  userJerseyId?: string | null;
}

export const useSaveSlot = (goalId: string) =>
  useGoalMutation(({ slotId, ...input }: SlotInput & { slotId?: string }, locale) =>
    slotId
      ? call(`/api/goals/${goalId}/slots/${slotId}`, locale, { method: "PATCH", body: JSON.stringify(input) })
      : call(`/api/goals/${goalId}/slots`, locale, { method: "POST", body: JSON.stringify(input) })
  );

export const useDeleteSlot = (goalId: string) =>
  useGoalMutation((slotId: string, locale) => call(`/api/goals/${goalId}/slots/${slotId}`, locale, { method: "DELETE" }));
