import { isLightColor } from "@/lib/color-contrast";

// Écran « Ton club » : seule exception à la palette, le fond prend la couleur du club.
// Grands textes seulement (4,2:1 au moins) ; les petits textes sont posés sur un bandeau bleu nuit.

const NIGHT_BLUE = "#0A1428";
const WHITE = "#FFFFFF";

export type ClubScreenColors = {
  background: string;
  text: string;
  /** Couleur du club en bandeau, quand elle ne peut pas servir de fond. */
  band: string | null;
};

/** Hexadécimal sur 6 chiffres en majuscules, ou null. */
function normalizeHex(color: string): string | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
  return `#${hex.toUpperCase()}`;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre deux couleurs hexadécimales valides. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function clubScreenColors(clubColor: string): ClubScreenColors {
  const color = normalizeHex(clubColor);
  if (!color) return { background: NIGHT_BLUE, text: WHITE, band: null };

  // Jamais de fond blanc ou crème.
  if (isLightColor(color)) return { background: NIGHT_BLUE, text: WHITE, band: color };

  // Le meilleur des deux atteint toujours au moins 4,4:1 (vérifié par les tests).
  const text = contrastRatio(color, WHITE) >= contrastRatio(color, NIGHT_BLUE) ? WHITE : NIGHT_BLUE;
  return { background: color, text, band: null };
}

export type ScarfColors = { body: string; text: string; band: string | null };

/**
 * Écharpe de l'écran Club (direction « Jour de match ») : tricotée dans la couleur du club, sur fond
 * bleu nuit. Couleur claire : le nom passe sur une bande bleu nuit. Couleur illisible : bordeaux.
 */
export function scarfColors(clubColor: string): ScarfColors {
  const color = normalizeHex(clubColor);
  if (!color) return { body: "#5C1A2B", text: WHITE, band: null };
  const screen = clubScreenColors(color);
  if (screen.band) return { body: color, text: WHITE, band: NIGHT_BLUE };
  return { body: color, text: screen.text, band: null };
}
