"use client";

import type { CSSProperties } from "react";
import { useChristmasSeason } from "@/hooks/useChristmasSeason";

type Flake = { className: string; style: CSSProperties };

/** Tirage stable : mêmes flocons à chaque rendu, pas d'écart serveur / navigateur. */
const rnd = (i: number, m: number) => {
  const x = Math.sin(i * 12.9898 + m * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const TOTAL = 32;
// Au-delà, réservés aux écrans larges : une vingtaine suffit sur un téléphone.
const ON_SMALL_SCREENS = 10;

const FLAKES: Flake[] = Array.from({ length: TOTAL }, (_, i) => {
  const depth = rnd(i, 3);
  const duration = 9 + depth * -4 + rnd(i, 5) * 8;
  const base: CSSProperties = {
    left: `${(rnd(i, 1) * 100).toFixed(2)}%`,
    animationDuration: `${duration.toFixed(1)}s`,
    // Délai négatif : la neige est déjà répartie sur l'écran à l'ouverture.
    animationDelay: `-${(rnd(i, 2) * duration).toFixed(1)}s`,
    ["--xmas-drift" as string]: `${((rnd(i, 4) - 0.5) * 80).toFixed(0)}px`,
    ["--xmas-spin" as string]: `${(60 + rnd(i, 6) * 180).toFixed(0)}deg`,
  };
  const responsive = i >= ON_SMALL_SCREENS ? " hidden md:block" : "";

  if (depth < 0.45) {
    // Loin : petits points flous
    const size = 2 + depth * 6;
    return {
      className: `xmas-flake xmas-flake-far${responsive}`,
      style: { ...base, width: size, height: size, opacity: 0.85, filter: `blur(${(0.6 + depth).toFixed(1)}px)` },
    };
  }
  if (depth < 0.85) {
    // Milieu : cristaux nets
    const size = 9 + depth * 10;
    return { className: `xmas-flake${responsive}`, style: { ...base, width: size, height: size, opacity: 0.9 } };
  }
  // Près : gros cristaux un peu flous, comme hors de la mise au point
  const size = 22 + depth * 14;
  return {
    className: `xmas-flake${responsive}`,
    style: { ...base, width: size, height: size, opacity: 0.75, filter: "blur(1.2px) drop-shadow(0 0 1.5px rgba(70, 90, 130, 0.55))" },
  };
});

/**
 * Neige plein écran en décembre (accueil et wishlist). Ne bloque aucun clic ;
 * immobile si l'utilisateur a demandé de réduire les animations (globals.css).
 */
export function Snowfall() {
  const inSeason = useChristmasSeason();
  if (!inSeason) return null;

  return (
    <div className="xmas-snow" aria-hidden>
      {FLAKES.map((flake, i) => (
        <span key={i} className={flake.className} style={flake.style} />
      ))}
    </div>
  );
}
