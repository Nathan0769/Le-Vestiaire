import sharp from "sharp";

const IMAGE_FETCH_TIMEOUT_MS = 6000;
const DEFAULT_MAX_PX = 400;

/** Retire la signature d'une adresse présignée avant de l'écrire dans les journaux. */
export function safeLogUrl(url: string): string {
  const q = url.indexOf("?");
  return q === -1 ? url : url.slice(0, q);
}

/**
 * Télécharge une image et la rend en PNG base64, pour Satori (next/og).
 *  1. Satori perd des images au-delà de 5 téléchargements en parallèle.
 *  2. Son décodeur plante sur certains WebP et PNG : tout passe par sharp.
 * La taille est réduite pour garder une réponse légère. La transparence est gardée.
 */
export async function fetchImageAsDataUri(
  url: string,
  { maxPx = DEFAULT_MAX_PX, label = "og" }: { maxPx?: number; label?: string } = {}
): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS) });
    if (!res.ok) {
      console.warn(`${label}: image fetch ${res.status} for ${safeLogUrl(url)}`);
      return null;
    }
    const rawType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!rawType.startsWith("image/")) {
      console.warn(`${label}: non-image content-type "${rawType}" for ${safeLogUrl(url)}`);
      return null;
    }
    const srcBuf = Buffer.from(await res.arrayBuffer());
    if (srcBuf.byteLength === 0) return null;

    const pngBuf = await sharp(srcBuf)
      .resize(maxPx, maxPx, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return `data:image/png;base64,${pngBuf.toString("base64")}`;
  } catch (err) {
    console.warn(`${label}: image processing failed for ${safeLogUrl(url)}`, err);
    return null;
  }
}
