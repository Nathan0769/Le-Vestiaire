import { z } from "zod";

/**
 * Règles des objectifs de collection, seule source pour les routes et pour
 * `GET /api/app/config` (l'app iOS lit les mêmes valeurs).
 */

/** Limite technique, tous types confondus : protège la base, pas une limite commerciale. */
export const MAX_FOLLOWED_GOALS = 20;
/** Objectifs libres d'un non-Supporter. Illimités pour un Supporter. */
export const MAX_FREE_CUSTOM_GOALS = 1;
export const MAX_SLOTS_PER_CUSTOM = 100;

export const GOAL_TITLE_MAX = 60;
export const SLOT_LABEL_MAX = 40;

// Le nom d'une case s'affiche sur un profil public : texte seul, jamais de balise
// ni de caractère de contrôle (saut de ligne compris).
const UNSAFE = /[<>\u0000-\u001f\u007f]/;

const safeText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !UNSAFE.test(s), { message: "Caractères non autorisés" });

export const goalTitleSchema = safeText(GOAL_TITLE_MAX);
export const slotLabelSchema = safeText(SLOT_LABEL_MAX);

const id = z.string().min(1).max(64);

export const createGoalSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CHAMPIONS_BIG5"), isPublic: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("FIFA_NATIONS"), isPublic: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("CLUB_SINCE_2000"), clubId: id, isPublic: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("CUSTOM"), title: goalTitleSchema, isPublic: z.boolean().optional() }).strict(),
]);

export const patchGoalSchema = z
  .object({ title: goalTitleSchema.optional(), isPublic: z.boolean().optional() })
  .strict()
  .refine((v) => v.title !== undefined || v.isPublic !== undefined, { message: "Rien à modifier" });

export const createSlotSchema = z
  .object({ label: slotLabelSchema, jerseyId: id.nullish(), userJerseyId: id.nullish() })
  .strict();

export const patchSlotSchema = z
  .object({
    label: slotLabelSchema.optional(),
    jerseyId: id.nullable().optional(),
    userJerseyId: id.nullable().optional(),
    position: z.number().int().min(0).max(MAX_SLOTS_PER_CUSTOM - 1).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Rien à modifier" });
