import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import {
  collectionItemFieldError,
  normalizePatchInputs,
  normalizePurchaseSourceDetail,
  type PatchInput,
} from "@/lib/collection-item-rules";
import { checkAchievements } from "@/lib/achievements/check";
import { currencyForCountry } from "@/lib/currency";
import { getCurrentUser } from "@/lib/get-current-user";
import { Prisma } from "@prisma/client";
import {
  getR2PresignedUrl,
  deleteFromR2,
  USER_JERSEY_PHOTOS_BUCKET,
} from "@/lib/r2-storage";
import {
  moderateRateLimit,
  standardRateLimit,
  getRateLimitIdentifier,
  checkRateLimit,
} from "@/lib/rate-limit";
import { isBlocked } from "@/lib/follow";
import {
  normalizeUserPhotoPaths,
  getRemovedPhotoPaths,
  maxUserJerseyPhotos,
} from "@/lib/user-jersey-photos";
import { isSupporter } from "@/lib/subscription";
import { hasExclusivityConflict } from "@/lib/patches/patch-exclusivity";
import { scopePatchVersionsToClub } from "@/lib/patches/find-active-version";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const currentUser = await getCurrentUser();

  const identifier = await getRateLimitIdentifier(currentUser?.id);
  const rateLimitResult = await checkRateLimit(standardRateLimit, identifier);
  if (!rateLimitResult.success) {
    return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
  }

  const item = await prisma.userJersey.findUnique({
    where: { id },
    include: {
      jersey: {
        include: {
          club: { include: { league: true } },
        },
      },
      patches: {
        include: {
          patch: { include: { versions: true } },
        },
      },
    },
  });

  if (!item) {
    return NextResponse.json(
      { error: "Maillot introuvable", code: "JERSEY_NOT_FOUND" },
      { status: 404 }
    );
  }

  const owner = await prisma.user.findUnique({
    where: { id: item.userId },
    select: { id: true, isPrivate: true },
  });

  if (!owner) {
    return NextResponse.json(
      { error: "Utilisateur introuvable", code: "USER_NOT_FOUND" },
      { status: 404 }
    );
  }

  // Gate privacy : profil privé accessible uniquement au owner et à ses followers
  if (owner.isPrivate && currentUser?.id !== owner.id) {
    const follow = currentUser
      ? await prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: currentUser.id,
              followingId: owner.id,
            },
          },
          select: { id: true },
        })
      : null;
    if (!follow) {
      return NextResponse.json({ error: "Profil privé", code: "PROFILE_PRIVATE" }, { status: 403 });
    }
  }

  // Gate block
  if (currentUser && (await isBlocked(currentUser.id, item.userId))) {
    return NextResponse.json({ error: "Accès bloqué", code: "ACCESS_BLOCKED" }, { status: 403 });
  }

  const userPhotoUrls = await Promise.all(
    item.userPhotoUrls.map((path) =>
      getR2PresignedUrl(USER_JERSEY_PHOTOS_BUCKET, path, 60 * 60)
    )
  );

  // Précision du lieu d'achat : réservée au propriétaire.
  const { purchaseSourceDetail, ...shared } = item;
  return NextResponse.json({
    ...shared,
    ...(currentUser?.id === owner.id && { purchaseSourceDetail }),
    patches: scopePatchVersionsToClub(item.patches, item.jersey.clubId),
    userPhotoUrl: userPhotoUrls[0] ?? null,
    userPhotoUrls,
    purchasePrice: item.purchasePrice ? Number(item.purchasePrice) : null,
    jersey: {
      ...item.jersey,
      retailPrice: item.jersey.retailPrice
        ? Number(item.jersey.retailPrice)
        : null,
    },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vous devez être connecté pour modifier votre collection" },
        { status: 401 }
      );
    }

    const identifier = await getRateLimitIdentifier(user.id);
    const rateLimitResult = await checkRateLimit(moderateRateLimit, identifier);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    const existing = await prisma.userJersey.findUnique({ where: { id } });

    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "Maillot introuvable dans votre collection", code: "COLLECTION_ITEM_NOT_FOUND" },
        { status: 404 }
      );
    }

    const {
      version,
      size,
      condition,
      hasTags = false,
      playerName,
      playerNumber,
      purchasePrice,
      purchaseCurrency,
      purchaseDate,
      purchaseSource,
      purchaseSourceDetail,
      notes,
      isGift,
      isFromMysteryBox,
      userPhotoUrl,
      userPhotoUrls,
      isSigned = false,
      signedBy,
      hasAuthCertificate = false,
      certificateUrl,
      matchDescription,
      matchDate,
      hasLongSleeves,
      patches,
    } = await request.json();

    const fieldError = collectionItemFieldError({
      version,
      size,
      condition,
      playerName,
      playerNumber,
      purchasePrice,
      purchaseCurrency,
      purchaseDate,
      purchaseSource,
      purchaseSourceDetail,
      notes,
      signedBy,
      matchDescription,
      certificateUrl,
    });
    if (fieldError) {
      return NextResponse.json({ ...fieldError }, { status: 400 });
    }

    let normalizedPatches: PatchInput[] | null = null;
    if (patches !== undefined && patches !== null) {
      const patchesResult = normalizePatchInputs(patches);
      if (!patchesResult.ok) {
        return NextResponse.json(
          { error: patchesResult.error, code: patchesResult.code },
          { status: 400 }
        );
      }
      normalizedPatches = patchesResult.patches;

      const refIds = normalizedPatches
        .map((p) => p.patchId)
        .filter((v): v is string => typeof v === "string");
      if (refIds.length > 0) {
        const referenced = await prisma.patch.findMany({
          where: { id: { in: refIds } },
          select: { family: true },
        });
        if (referenced.length !== refIds.length) {
          return NextResponse.json(
            { error: "Un ou plusieurs patches sont introuvables", code: "PATCH_NOT_FOUND" },
            { status: 400 }
          );
        }
        if (hasExclusivityConflict(referenced.map((p) => p.family))) {
          return NextResponse.json(
            {
              error:
                "Un maillot ne peut pas porter à la fois un badge de championnat et un badge de compétition continentale", code: "PATCH_CONFLICT",
            },
            { status: 400 }
          );
        }
      }
    }

    // Photos perso : ne toucher au champ que si le client l'a envoye (array ou legacy).
    const photosProvided =
      userPhotoUrls !== undefined || userPhotoUrl !== undefined;
    let nextPhotoPaths: string[] | null = null;
    if (photosProvided) {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { plan: true },
      });
      const photosResult = normalizeUserPhotoPaths(
        userPhotoUrls !== undefined ? userPhotoUrls : userPhotoUrl,
        maxUserJerseyPhotos(isSupporter(dbUser))
      );
      if (!photosResult.ok) {
        return NextResponse.json({ error: photosResult.error, code: photosResult.code }, { status: 400 });
      }
      nextPhotoPaths = photosResult.paths;

      const removed = getRemovedPhotoPaths(existing.userPhotoUrls, nextPhotoPaths);
      for (const path of removed) {
        try {
          await deleteFromR2(USER_JERSEY_PHOTOS_BUCKET, path);
        } catch (err) {
          console.error("Erreur suppression ancienne photo:", err);
        }
      }
    }

    const parsedPurchasePrice =
      purchasePrice !== null && purchasePrice !== undefined
        ? parseFloat(purchasePrice.toString())
        : null;

    // Devise envoyée = choix explicite. Sinon (app iOS sans sélecteur) on garde
    // celle de l'item, sauf premier prix saisi : préférence du user, puis pays de
    // l'IP. Le premier prix fixe aussi la préférence si elle est absente.
    let nextCurrency: string | undefined = purchaseCurrency ?? undefined;
    let savePreferredCurrency = false;
    if (parsedPurchasePrice !== null) {
      const owner = await prisma.user.findUnique({
        where: { id: user.id },
        select: { currency: true },
      });
      if (!nextCurrency && existing.purchasePrice === null) {
        nextCurrency =
          owner?.currency ?? currencyForCountry(request.headers.get("x-vercel-ip-country"));
      }
      // L'EUR par défaut d'un ancien item n'est pas un choix : seule une devise
      // choisie ou détectée devient la préférence.
      savePreferredCurrency = !owner?.currency && !!nextCurrency;
    }

    const updateData: Prisma.UserJerseyUpdateInput = {
      ...(version && { version }),
      size,
      condition,
      hasTags,
      playerName: playerName || null,
      playerNumber: playerNumber
        ? parseInt(playerNumber.toString(), 10)
        : null,
      purchasePrice: parsedPurchasePrice,
      ...(nextCurrency && { purchaseCurrency: nextCurrency }),
      purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
      // Absent (app plus ancienne) : on garde la valeur enregistrée.
      ...(purchaseSource !== undefined && { purchaseSource: purchaseSource || null }),
      ...(normalizePurchaseSourceDetail(purchaseSource, purchaseSourceDetail) !== undefined && {
        purchaseSourceDetail: normalizePurchaseSourceDetail(purchaseSource, purchaseSourceDetail),
      }),
      notes: notes || null,
      isGift: isGift || false,
      isFromMysteryBox: isFromMysteryBox || false,
      isSigned,
      signedBy: isSigned ? signedBy || null : null,
      hasAuthCertificate,
      certificateUrl: hasAuthCertificate ? certificateUrl || null : null,
      matchDescription: matchDescription || null,
      matchDate: matchDate ? new Date(matchDate) : null,
      ...(hasLongSleeves !== undefined && { hasLongSleeves: Boolean(hasLongSleeves) }),
      updatedAt: new Date(),
      ...(nextPhotoPaths !== null && {
        userPhotoUrls: nextPhotoPaths,
      }),
    };

    const updated = await prisma.$transaction(async (tx) => {
      if (normalizedPatches !== null) {
        await tx.userJerseyPatch.deleteMany({ where: { userJerseyId: id } });
        if (normalizedPatches.length > 0) {
          await tx.userJerseyPatch.createMany({
            data: normalizedPatches.map((p) => ({
              userJerseyId: id,
              patchId: p.patchId ?? null,
              customLabel: p.customLabel ?? null,
            })),
          });
        }
      }
      return tx.userJersey.update({
        where: { id },
        data: updateData,
        include: {
          jersey: {
            include: {
              club: {
                include: { league: true },
              },
            },
          },
          patches: {
            include: {
              patch: { include: { versions: true } },
            },
          },
        },
      });
    });

    if (savePreferredCurrency) {
      await prisma.user.update({
        where: { id: user.id },
        data: { currency: nextCurrency },
      });
    }

    let newAchievements: Awaited<ReturnType<typeof checkAchievements>> = [];
    try {
      newAchievements = await checkAchievements(user.id, "collection.update");
    } catch (achievementError) {
      console.error("checkAchievements failed on collection.update:", achievementError);
    }

    const signedPhotoUrls = await Promise.all(
      updated.userPhotoUrls.map((path) =>
        getR2PresignedUrl(USER_JERSEY_PHOTOS_BUCKET, path, 60 * 60)
      )
    );

    return NextResponse.json({
      success: true,
      message: "Maillot mis à jour avec succès",
      newAchievements,
      userJersey: {
        ...updated,
        patches: scopePatchVersionsToClub(updated.patches, updated.jersey.clubId),
        purchasePrice: updated.purchasePrice
          ? Number(updated.purchasePrice)
          : null,
        userPhotoUrl: signedPhotoUrls[0] ?? null,
        userPhotoUrls: signedPhotoUrls,
        userPhotoPaths: updated.userPhotoUrls,
        jersey: {
          ...updated.jersey,
          retailPrice: updated.jersey.retailPrice
            ? Number(updated.jersey.retailPrice)
            : null,
        },
      },
    });
  } catch (error) {
    console.error("Erreur PATCH /api/user-jerseys/[id]:", error);
    return NextResponse.json(
      { error: "Erreur serveur interne" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vous devez être connecté" },
        { status: 401 }
      );
    }

    const deleteIdentifier = await getRateLimitIdentifier(user.id);
    const deleteRateLimit = await checkRateLimit(moderateRateLimit, deleteIdentifier);
    if (!deleteRateLimit.success) {
      return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
    }

    const existing = await prisma.userJersey.findUnique({ where: { id } });

    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "Maillot introuvable dans votre collection", code: "COLLECTION_ITEM_NOT_FOUND" },
        { status: 404 }
      );
    }

    for (const path of existing.userPhotoUrls) {
      try {
        await deleteFromR2(USER_JERSEY_PHOTOS_BUCKET, path);
      } catch (err) {
        console.error("Erreur suppression photo:", err);
      }
    }

    // Soft-delete du Post JERSEY_ADD associé pour ne pas garder une card
    // orpheline dans les feeds (référence brisée, pas de FK).
    await prisma.$transaction(async (tx) => {
      await tx.post.updateMany({
        where: {
          type: "JERSEY_ADD",
          referenceId: id,
          deletedAt: null,
        },
        data: { deletedAt: new Date() },
      });
      await tx.userJersey.delete({ where: { id } });
    });

    return NextResponse.json({
      success: true,
      message: "Maillot retiré de votre collection",
    });
  } catch (error) {
    console.error("Erreur DELETE /api/user-jerseys/[id]:", error);
    return NextResponse.json(
      { error: "Erreur serveur interne" },
      { status: 500 }
    );
  }
}
