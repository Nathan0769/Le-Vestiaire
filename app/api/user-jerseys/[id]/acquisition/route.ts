import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/get-current-user";
import { standardRateLimit, getRateLimitIdentifier, checkRateLimit } from "@/lib/rate-limit";
import { acquisitionFieldError } from "@/lib/collection-item-rules";
import { acquisitionWrite } from "@/lib/acquisition-choices";
import { currencyForCountry } from "@/lib/currency";

/**
 * Réponse à « Comment l'as-tu eu ? » après l'ajout (spec
 * docs/specs/2026-12-22-achete-chez.md). N'écrit que la provenance : la route
 * d'édition complète remplacerait tous les champs du maillot.
 *
 * Débit `standard` (20/min) et non `moderate` (10/h, partagé avec l'édition) :
 * un membre qui ajoute une dizaine de maillots d'affilée répond à chaque fois.
 * Écriture limitée au propriétaire et à 4 champs validés.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const identifier = await getRateLimitIdentifier(user.id);
    const rateLimitResult = await checkRateLimit(standardRateLimit, identifier);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
    }
    // Propriétaire d'abord : une erreur de validation ne doit rien dire du maillot d'un autre.
    const existing = await prisma.userJersey.findUnique({
      where: { id },
      select: { userId: true, purchasePrice: true },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "Maillot introuvable dans votre collection", code: "COLLECTION_ITEM_NOT_FOUND" },
        { status: 404 }
      );
    }

    const { choice, purchasePrice, purchaseCurrency, purchaseSourceDetail } = body as Record<string, unknown>;

    const price =
      purchasePrice === null || purchasePrice === undefined || purchasePrice === ""
        ? null
        : parseFloat(String(purchasePrice));
    const write = acquisitionWrite({ choice, price, detail: purchaseSourceDetail });
    if (!write) {
      return NextResponse.json({ error: "Lieu d'achat invalide", code: "PURCHASE_SOURCE_INVALID" }, { status: 400 });
    }

    // Seuls les champs écrits ici sont validés : la taille et l'état ne sont pas
    // envoyés (les exiger refusait toutes les réponses, 23/12/2026).
    const fieldError = acquisitionFieldError({ purchasePrice: price, purchaseCurrency, purchaseSourceDetail });
    if (fieldError) {
      return NextResponse.json({ ...fieldError }, { status: 400 });
    }

    // Devise : celle envoyée, sinon préférence du membre, sinon pays de l'IP.
    let currency: string | undefined;
    if (write.purchasePrice !== undefined) {
      const owner = await prisma.user.findUnique({ where: { id: user.id }, select: { currency: true } });
      currency =
        (typeof purchaseCurrency === "string" ? purchaseCurrency : undefined) ??
        owner?.currency ??
        currencyForCountry(request.headers.get("x-vercel-ip-country"));
      if (!owner?.currency) {
        await prisma.user.update({ where: { id: user.id }, data: { currency } });
      }
    }

    const updated = await prisma.userJersey.update({
      where: { id },
      data: {
        ...write,
        ...(currency && { purchaseCurrency: currency }),
      },
      select: {
        id: true,
        purchaseSource: true,
        purchaseSourceDetail: true,
        purchasePrice: true,
        purchaseCurrency: true,
        isGift: true,
        isFromMysteryBox: true,
      },
    });

    return NextResponse.json({
      success: true,
      userJersey: { ...updated, purchasePrice: updated.purchasePrice ? Number(updated.purchasePrice) : null },
    });
  } catch (error) {
    console.error("Erreur PATCH /api/user-jerseys/[id]/acquisition:", error);
    return NextResponse.json({ error: "Erreur serveur interne" }, { status: 500 });
  }
}
