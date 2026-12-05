import { z } from "zod";

// Liste des maillots détourés, publiée sur R2 par scripts/recap/build-cutouts.ts --apply.
// Sans liste lisible, chaque maillot garde sa photo dans un cadre blanc.

const CUTOUTS_PATH = "recap/2026/cutouts";
const TIMEOUT_MS = 5_000;

const manifestSchema = z.object({
  jerseyIds: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)),
});

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export function parseCutoutManifest(body: unknown): ReadonlySet<string> {
  const parsed = manifestSchema.safeParse(body);
  return new Set(parsed.success ? parsed.data.jerseyIds : []);
}

export function cutoutUrl(base: string, jerseyId: string): string {
  return `${base}/${CUTOUTS_PATH}/${jerseyId}.webp`;
}

/** Lue une fois par calcul. Une panne de R2 ne bloque jamais le récap. */
export async function loadCutoutIds(
  base: string | undefined,
  fetcher: Fetcher = fetch
): Promise<ReadonlySet<string>> {
  if (!base?.startsWith("https://")) return new Set();
  try {
    const response = await fetcher(`${base}/${CUTOUTS_PATH}/manifest.json`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? parseCutoutManifest(await response.json()) : new Set();
  } catch {
    return new Set();
  }
}

export type RecapCutouts = { base: string; ids: ReadonlySet<string> };

export const NO_CUTOUTS: RecapCutouts = { base: "", ids: new Set() };

export async function loadRecapCutouts(): Promise<RecapCutouts> {
  const base = process.env.CLOUDFLARE_R2_STATIC_PUBLIC_URL;
  const ids = await loadCutoutIds(base);
  return ids.size > 0 && base ? { base, ids } : NO_CUTOUTS;
}
