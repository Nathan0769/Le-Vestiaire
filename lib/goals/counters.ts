import { redis } from "@/lib/redis";
import type { GoalKindValue } from "@/lib/goals/progress";

/**
 * Deux compteurs anonymes, à relire 3 mois après la sortie (spec objectifs) :
 * objectifs créés par type, et offres Supporter affichées au refus GOAL_FREE_LIMIT.
 * Aucune donnée personnelle : une clé par mois, qui expire seule.
 */
export const COUNTER_TTL_SECONDS = 34_128_000; // 395 jours, environ 13 mois

const GOAL_KINDS: GoalKindValue[] = ["CHAMPIONS_BIG5", "FIFA_NATIONS", "CLUB_SINCE_2000", "CUSTOM"];
const PLATFORMS = ["web", "ios"] as const;
export type Platform = (typeof PLATFORMS)[number];

const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const createdKey = (kind: GoalKindValue, d: Date) => `goals:created:${kind}:${monthKey(d)}`;
const offerKey = (platform: Platform, d: Date) => `goals:supporter_offer:${platform}:${monthKey(d)}`;

async function bump(key: string): Promise<void> {
  try {
    const pipe = redis.pipeline();
    pipe.incr(key);
    pipe.expire(key, COUNTER_TTL_SECONDS);
    await pipe.exec();
  } catch {
    // Statistique facultative : jamais bloquante.
  }
}

export const incrGoalCreated = (kind: GoalKindValue, now = new Date()) => bump(createdKey(kind, now));
export const incrSupporterOffer = (platform: Platform, now = new Date()) => bump(offerKey(platform, now));

/** L'app envoie `Origin: levestiaire://app` et `X-App-Version` (forgeable : simple statistique). */
export function requestPlatform(request: Request): Platform {
  if (request.headers.get("x-app-version")) return "ios";
  if (request.headers.get("origin")?.startsWith("levestiaire://")) return "ios";
  return "web";
}

export interface GoalCounterMonth {
  month: string;
  created: Record<GoalKindValue, number>;
  supporterOffer: Record<Platform, number>;
}

/** Compteurs des `months` derniers mois, le plus récent d'abord (lecture admin). */
export async function readGoalCounters(months: number, now = new Date()): Promise<GoalCounterMonth[]> {
  const dates = Array.from({ length: months }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
  const keys = dates.flatMap((d) => [...GOAL_KINDS.map((k) => createdKey(k, d)), ...PLATFORMS.map((p) => offerKey(p, d))]);
  const values = await redis.mget<(number | string | null)[]>(...keys);
  const per = GOAL_KINDS.length + PLATFORMS.length;
  return dates.map((d, i) => {
    const row = values.slice(i * per, (i + 1) * per).map((v) => Number(v ?? 0));
    return {
      month: monthKey(d),
      created: Object.fromEntries(GOAL_KINDS.map((k, j) => [k, row[j]])) as Record<GoalKindValue, number>,
      supporterOffer: Object.fromEntries(PLATFORMS.map((p, j) => [p, row[GOAL_KINDS.length + j]])) as Record<Platform, number>,
    };
  });
}
