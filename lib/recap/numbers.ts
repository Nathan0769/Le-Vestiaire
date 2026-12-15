/**
 * Nombre isolé d'une légende, avec « % » collé ou séparé par une espace. Jamais une saison
 * (« 2001-02 », « 2010/11 ») ni un nombre collé à une lettre. Sans dépendance : sert au site et aux images.
 */
export const NUMBER = /(?<![\p{L}\d\-/])(?:\d{1,3}(?:[  ]\d{3})+|\d+)(?:[   ]?%)?(?![\p{L}\d\-/])/gu;

export type CaptionPart = { text: string; number: boolean };

/** Découpe une légende pour mettre ses nombres en or, hors des passages `keep` (nom d'un maillot). */
export function captionParts(text: string, keep: readonly string[] = []): CaptionPart[] {
  const kept: [number, number][] = [];
  for (const k of keep) {
    if (!k) continue;
    for (let i = text.indexOf(k); i >= 0; i = text.indexOf(k, i + k.length)) kept.push([i, i + k.length]);
  }
  const parts: CaptionPart[] = [];
  let last = 0;
  for (const match of text.matchAll(NUMBER)) {
    const start = match.index;
    if (kept.some(([a, b]) => start >= a && start < b)) continue;
    if (start > last) parts.push({ text: text.slice(last, start), number: false });
    parts.push({ text: match[0], number: true });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), number: false });
  return parts;
}
