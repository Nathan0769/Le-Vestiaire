/**
 * Photos perso d'un maillot du feed, dans l'ordre de la collection.
 * `customPhotoUrl` (la première) reste pour les apps iOS déjà installées, qui ne
 * lisent pas `photoUrls`.
 */
export async function feedJerseyPhotos(
  paths: string[],
  sign: (path: string) => Promise<string>
): Promise<{ customPhotoUrl: string | null; photoUrls: string[] }> {
  const photoUrls = await Promise.all(paths.map(sign));
  return { customPhotoUrl: photoUrls[0] ?? null, photoUrls };
}
