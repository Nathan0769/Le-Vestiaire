/**
 * Chrono « Jour de match » (spec §17) : une minute par écran présent, de 1' (intro) à 90' (carte finale).
 * L'écran le plus proche de la mi-temps, hors premier et dernier, affiche « 45'+2 ».
 */
export type ScreenMinute = { minute: number; added: number };

const HALF_TIME = 45;
const STOPPAGE = 2;

export function screenMinutes(count: number): ScreenMinute[] {
  if (count <= 0) return [];
  if (count === 1) return [{ minute: 90, added: 0 }];
  const raw = Array.from({ length: count }, (_, i) => Math.round(1 + (i * 89) / (count - 1)));
  let half = -1;
  for (let i = 1; i < count - 1; i++) {
    if (half === -1 || Math.abs(raw[i] - HALF_TIME) < Math.abs(raw[half] - HALF_TIME)) half = i;
  }
  return raw.map((minute, i) => (i === half ? { minute: HALF_TIME, added: STOPPAGE } : { minute, added: 0 }));
}
