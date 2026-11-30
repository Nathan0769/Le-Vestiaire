import type { z } from "zod";
import type {
  PROFILE_KEYS,
  recapDataSchema,
  recapResponseSchema,
  recapScreenSchema,
} from "@/lib/recap/schema";

export type { RecapPhase } from "@/lib/recap/window";
export type RecapScreen = z.infer<typeof recapScreenSchema>;
export type RecapData = z.infer<typeof recapDataSchema>;
export type RecapKind = RecapData["kind"];
export type RecapResponse = z.infer<typeof recapResponseSchema>;
export type RecapProfileKey = (typeof PROFILE_KEYS)[number];
