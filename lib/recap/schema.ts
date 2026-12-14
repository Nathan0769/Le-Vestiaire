import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { MAX_RANKING_LINES, MIN_GROUP_SIZE, MIN_RANKING_LINES } from "./config";

/**
 * Contrat du récap : données figées en base (`YearRecap.data`, montants en EUR)
 * et réponse de `GET /api/recap/2026` (montants dans `currency`). Objets stricts :
 * un champ imprévu (e-mail, prix d'un maillot, offre) est refusé.
 */

export const RECAP_DATA_VERSION = 1;

/** Types d'écran, dans l'ordre d'affichage. L'app iOS ignore un type inconnu. */
export const SCREEN_TYPES = [
  "intro", "count", "club", "era", "gem", "profile", "player", "wish", "final",
] as const;

export const PROFILE_KEYS = [
  "keeper", "special", "daredevil", "autograph", "away", "pro", "curator", "newcomer",
  "gifted", "national", "third", "nostalgic", "printer", "loyal", "globetrotter", "allrounder",
] as const;

const count = z.number().int().positive();
const year = z.number().int().min(1850).max(2100);
const percent = z.number().int().min(0).max(100);
// Une comparaison flatteuse ou rien : jamais affichée sous 50 %.
/** « Top X % » : 1 à 50, null au-delà (pas flatteur). */
const topPercent = z.number().int().min(1).max(50).nullable();
// « 1 sur X » : null quand le profil compte moins de 5 membres.
const oneIn = count.nullable();
const amount = z.number().nonnegative();
const httpsUrl = z.url({ protocol: /^https$/ });

export const recapJerseySchema = z.strictObject({
  jerseyId: z.string().min(1),
  name: z.string().min(1),
  clubName: z.string().min(1),
  season: z.string(),
  type: z.string().min(1),
  imageUrl: httpsUrl,
  /** Maillot détouré ; null : photo du catalogue dans un cadre blanc. */
  cutoutUrl: httpsUrl.nullable(),
});

const playerSchema = z.strictObject({
  name: z.string().min(1),
  /** Null si les maillots n'ont pas tous le même numéro. */
  number: z.number().int().nonnegative().nullable(),
  count: z.number().int().min(2),
});

const gemSchema = z
  .strictObject({
    type: z.literal("gem"),
    jersey: recapJerseySchema,
    /** Les 3 maillots de la devinette ; null : la réponse s'affiche directement. */
    choices: z.array(recapJerseySchema).length(3).nullable(),
  })
  .refine((s) => !s.choices || s.choices.some((c) => c.jerseyId === s.jersey.jerseyId), {
    message: "La bonne réponse doit être parmi les choix",
  });

const finalSchema = z.strictObject({
  type: z.literal("final"),
  count,
  topPercent,
  /** Les mieux cotées d'abord, sans leur montant. */
  gems: z.array(recapJerseySchema).max(3),
  club: z.strictObject({ name: z.string().min(1), count, sharePercent: percent }).nullable(),
  profile: z.strictObject({ key: z.enum(PROFILE_KEYS), oneIn }).nullable(),
  player: playerSchema.nullable(),
  era: z.strictObject({ years: z.number().int().min(2), firstYear: year, lastYear: year }).nullable(),
  month: z.strictObject({ month: z.number().int().min(1).max(12), count }).nullable(),
  tour: z.strictObject({ clubs: count, leagues: count }).nullable(),
  /** Collection d'un seul maillot ; `addedMonth` null pour « Ton vestiaire ». */
  single: z
    .strictObject({ jersey: recapJerseySchema, addedMonth: z.number().int().min(1).max(12).nullable() })
    .nullable(),
});

export const recapScreenSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("intro"), jersey: recapJerseySchema }),
  z.strictObject({
    type: z.literal("count"),
    count,
    topPercent,
    jerseys: z.array(recapJerseySchema).min(1).max(7),
  }),
  z.strictObject({
    type: z.literal("club"),
    clubId: z.string().min(1),
    name: z.string().min(1),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    count: z.number().int().min(2),
    sharePercent: percent,
    firstYear: year.nullable(),
    lastYear: year.nullable(),
    jerseys: z.array(recapJerseySchema).min(1).max(3),
  }),
  z.strictObject({
    type: z.literal("era"),
    years: z.number().int().min(2),
    oldest: z.strictObject({ year, jersey: recapJerseySchema }),
    newest: z.strictObject({ year, jersey: recapJerseySchema }),
  }),
  gemSchema,
  z.strictObject({
    type: z.literal("profile"),
    key: z.enum(PROFILE_KEYS),
    oneIn,
    jerseys: z.array(recapJerseySchema).max(9),
  }),
  z.strictObject({ type: z.literal("player"), ...playerSchema.shape }),
  z.strictObject({ type: z.literal("wish"), jersey: recapJerseySchema }),
  finalSchema,
]);

const kindSchema = z.enum(["SEASON", "LOCKER"]);

/** `YearRecap.data` : montants en EUR, devise et taux du membre figés avec le récap. */
export const recapDataSchema = z.strictObject({
  version: z.literal(RECAP_DATA_VERSION),
  kind: kindSchema,
  money: z.strictObject({ currency: z.enum(SUPPORTED_CURRENCIES), rateToEur: z.number().positive() }),
  screens: z.array(recapScreenSchema).min(1),
});

/** `YearRecapSummary.internal` : référence des comparaisons, figée au 31 décembre. */
export const recapInternalSchema = z.strictObject({
  /** Nombre d'ajouts en 2026 -> nombre de membres. */
  additions: z.record(z.string().regex(/^[1-9]\d*$/), count),
  /** Membres avec un profil (3 maillots ou plus au 31 décembre). */
  profiledMembers: z.number().int().nonnegative(),
  profiles: z.partialRecord(z.enum(PROFILE_KEYS), count),
});

const groupSize = z.number().int().min(MIN_GROUP_SIZE);
const rankingOf = <T extends z.ZodType>(line: T) =>
  z.array(line).min(MIN_RANKING_LINES).max(MAX_RANKING_LINES).nullable();

/** `YearRecapSummary.publicData` : catalogue et effectifs d'au moins 5 membres, rien d'autre. */
export const recapPublicSummarySchema = z.strictObject({
  version: z.literal(1),
  totals: z.strictObject({ jerseys: count, countries: z.number().int().nonnegative() }).nullable(),
  mostAdded: rankingOf(z.strictObject({ jersey: recapJerseySchema, members: groupSize })),
  topRated: rankingOf(
    z.strictObject({ jersey: recapJerseySchema, average: z.number().min(0).max(5), ratings: groupSize })
  ),
  topClubs: rankingOf(z.strictObject({ clubId: z.string().min(1), name: z.string().min(1), members: groupSize })),
  topValues: rankingOf(z.strictObject({ jersey: recapJerseySchema, valueEur: z.number().int().nonnegative() })),
});

export const recapResponseSchema = z.strictObject({
  phase: z.enum(["BEFORE", "OPEN", "CLOSED"]),
  opensAt: z.iso.datetime(),
  closesAt: z.iso.datetime(),
  isSupporter: z.boolean(),
  recap: z
    .strictObject({
      year: z.literal(2026),
      kind: kindSchema,
      /** Lu à chaque requête, pas figé : il suit un changement de pseudo. */
      username: z.string().min(1),
      currency: z.enum(SUPPORTED_CURRENCIES),
      screens: z.array(recapScreenSchema).min(1),
    })
    .nullable(),
  share: z
    .strictObject({
      id: z.string().length(12),
      url: z.url(),
      showUsername: z.boolean(),
      showPlayer: z.boolean(),
    })
    .nullable(),
});
