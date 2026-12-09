import { Prisma } from "@prisma/client";
import { getRatesToEur } from "@/lib/fx";
import { loadValuationContext } from "@/lib/market-value/valuation-context";
import prisma from "@/lib/prisma";
import type { RecapData } from "@/types/recap";
import { additionsHistogram } from "./compare";
import { computeRecap } from "./compute";
import { loadRecapCutouts } from "./cutouts";
import { loadRecapMembers } from "./load";
import type { RecapShareRow } from "./response";
import { recapDataSchema, recapInternalSchema } from "./schema";
import type { RecapInternal } from "./types";
import { RECAP_YEAR, SEASON_END, SEASON_START, isRecapVisible, recapPhase } from "./window";

export type RecapResult =
  /** Avant l'ouverture sans aperçu, ou après la fermeture. */
  | { status: "HIDDEN" }
  /** Compte sans maillot. */
  | { status: "EMPTY" }
  /** Référence du 31 décembre absente : aucun récap n'est calculé sans elle. */
  | { status: "NOT_READY" }
  | {
      status: "READY";
      /** Null pour un aperçu, qui n'est jamais écrit. */
      recapId: string | null;
      data: RecapData;
      share: RecapShareRow | null;
    };

/**
 * Aperçu avant le 1er janvier (admins et comptes de test seulement) : le « top X % » est calculé
 * en direct, en une requête, sur les mêmes membres que la référence (ni bannis ni admins), plus
 * celui qui regarde. Le « 1 sur X » demanderait le profil de chaque membre : absent de l'aperçu.
 */
async function loadPreviewReference(userId: string): Promise<RecapInternal> {
  const rows = await prisma.userJersey.groupBy({
    by: ["userId"],
    where: {
      createdAt: { gte: SEASON_START, lt: SEASON_END },
      OR: [{ userId }, { user: { banned: false, role: { notIn: ["admin", "superadmin"] } } }],
    },
    _count: { _all: true },
  });
  return { additions: additionsHistogram(rows.map((r) => r._count._all)), profiledMembers: 0, profiles: {} };
}

const RECAP_SELECT = {
  id: true,
  kind: true,
  data: true,
  jerseyCount: true,
  share: {
    select: { id: true, showUsername: true, showPlayer: true, revokedAt: true },
  },
} satisfies Prisma.YearRecapSelect;

type RecapRow = Prisma.YearRecapGetPayload<{ select: typeof RECAP_SELECT }>;

const keyOf = (userId: string) => ({ userId_year: { userId, year: RECAP_YEAR } });

export function isDuplicateError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function toReady(row: RecapRow): RecapResult {
  return { status: "READY", recapId: row.id, data: recapDataSchema.parse(row.data), share: row.share };
}

async function loadReference(): Promise<RecapInternal | null> {
  const summary = await prisma.yearRecapSummary.findUnique({
    where: { year: RECAP_YEAR },
    select: { internal: true },
  });
  return summary && recapInternalSchema.parse(summary.internal);
}

/**
 * « Ton vestiaire » suit la collection tant qu'il n'a pas été partagé : sinon un
 * compte resterait figé à 1 maillot dès sa première visite.
 */
async function isOutdated(userId: string, row: RecapRow): Promise<boolean> {
  if (row.kind !== "LOCKER" || row.share) return false;
  const count = await prisma.userJersey.count({ where: { userId } });
  return count > 0 && count !== row.jerseyCount;
}

/**
 * Récap d'un membre : lu s'il est figé, sinon calculé puis enregistré. L'id vient
 * de la session, jamais du client.
 */
export async function getRecap(input: {
  userId: string;
  now: Date;
  canPreview: boolean;
}): Promise<RecapResult> {
  const { userId, now, canPreview } = input;
  if (!isRecapVisible(now, canPreview)) return { status: "HIDDEN" };
  const isPreview = recapPhase(now) === "BEFORE";

  const existing = await prisma.yearRecap.findUnique({ where: keyOf(userId), select: RECAP_SELECT });
  if (existing && (isPreview || !(await isOutdated(userId, existing)))) return toReady(existing);

  const [member] = await loadRecapMembers([userId], await loadRecapCutouts());
  if (!member || member.items.length === 0) return { status: "EMPTY" };

  const reference = (await loadReference()) ?? (isPreview ? await loadPreviewReference(userId) : null);
  if (!reference) return { status: "NOT_READY" };

  const rates = await getRatesToEur();
  const jerseyIds = [...new Set(member.items.map((i) => i.jersey.jerseyId))];
  const computed = computeRecap(member, reference, await loadValuationContext(jerseyIds, rates));
  if (!computed) return { status: "EMPTY" };
  if (isPreview) return { status: "READY", recapId: null, data: computed.data, share: null };

  const values = {
    kind: computed.data.kind,
    dataVersion: computed.data.version,
    data: computed.data satisfies Prisma.InputJsonValue,
    jerseyCount: computed.jerseyCount,
  };

  if (existing) {
    // Sans effet si le récap vient d'être partagé ou recalculé par un autre appel.
    await prisma.yearRecap.updateMany({
      where: { id: existing.id, jerseyCount: existing.jerseyCount, share: { is: null } },
      data: { ...values, computedAt: now },
    });
  } else {
    try {
      await prisma.yearRecap.create({ data: { userId, year: RECAP_YEAR, ...values } });
    } catch (error) {
      // Deux ouvertures simultanées : on garde le récap écrit en premier.
      if (!isDuplicateError(error)) throw error;
    }
  }

  const saved = await prisma.yearRecap.findUnique({ where: keyOf(userId), select: RECAP_SELECT });
  return saved ? toReady(saved) : { status: "EMPTY" };
}
