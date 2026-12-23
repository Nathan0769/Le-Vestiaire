import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { standardRateLimit, getRateLimitIdentifier, checkRateLimit } from "@/lib/rate-limit";

/** Auth puis rate limit standard, communs à toutes les routes objectifs. */
export async function guard(): Promise<{ user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>> } | { response: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "Non autorisé" }, { status: 401 }) };
  const rate = await checkRateLimit(standardRateLimit, await getRateLimitIdentifier(user.id));
  if (!rate.success) return { response: NextResponse.json({ error: "Trop de requêtes" }, { status: 429 }) };
  return { user };
}

export const goalNotFound = () => NextResponse.json({ error: "Objectif introuvable", code: "GOAL_NOT_FOUND" }, { status: 404 });
export const goalReadOnly = () =>
  NextResponse.json({ error: "Objectif en lecture seule : redeviens Supporter pour le modifier", code: "GOAL_READ_ONLY" }, { status: 403 });
export const invalidInput = () => NextResponse.json({ error: "Données invalides" }, { status: 400 });
export const serverError = (error: unknown) => {
  console.error("Erreur objectifs:", error);
  return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
};

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export const goalNotCustom = () =>
  NextResponse.json({ error: "Seul un objectif libre a des cases à modifier", code: "GOAL_NOT_CUSTOM" }, { status: 400 });

/** Codes écrits en clair : `error-codes.test.ts` les relève dans le code. */
export function slotRefusal(code: "JERSEY_NOT_FOUND" | "COLLECTION_ITEM_NOT_FOUND" | "GOAL_SLOT_DUPLICATE" | "GOAL_SLOT_LIMIT") {
  switch (code) {
    case "JERSEY_NOT_FOUND":
      return NextResponse.json({ error: "Maillot introuvable", code: "JERSEY_NOT_FOUND" }, { status: 404 });
    case "COLLECTION_ITEM_NOT_FOUND":
      return NextResponse.json({ error: "Maillot de collection introuvable", code: "COLLECTION_ITEM_NOT_FOUND" }, { status: 404 });
    case "GOAL_SLOT_DUPLICATE":
      return NextResponse.json({ error: "Ce maillot est déjà dans une case de cet objectif", code: "GOAL_SLOT_DUPLICATE" }, { status: 409 });
    case "GOAL_SLOT_LIMIT":
      return NextResponse.json({ error: "Limite de cases atteinte", code: "GOAL_SLOT_LIMIT" }, { status: 409 });
  }
}
