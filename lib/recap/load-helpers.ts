/** Logo du site : remplace une image de catalogue absente ou invalide. */
const FALLBACK_IMAGE_URL = "https://pub-ad003198168b4f5c8a2c78eb57da8afd.r2.dev/logo-app/logo.png";

/** Une seule image invalide au catalogue ne doit pas priver un membre de son récap. */
export function safeImageUrl(url: string): string {
  try {
    return new URL(url).protocol === "https:" ? url : FALLBACK_IMAGE_URL;
  } catch {
    return FALLBACK_IMAGE_URL;
  }
}

export function chunk<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size)
  );
}
