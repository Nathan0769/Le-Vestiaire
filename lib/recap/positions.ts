/**
 * Profils en postes (spec §17, direction « Jour de match ») : le maillot du membre est posé au poste de son
 * profil sur un tableau tactique en 4-2-3-1. Terrain de 100 × 64 unités, banc dessous. Le nom du poste est
 * traduit (`Recap.positions.<clé>`) ; ce fichier ne garde que la géométrie.
 */
import type { PROFILE_KEYS } from "@/lib/recap/schema";

export type Point = readonly [number, number];
type ProfileKey = (typeof PROFILE_KEYS)[number];

const base = {
  g: [5, 32], lg: [22, 8], dc1: [20, 23], dc2: [20, 41], ld: [22, 56], m1: [40, 23], m2: [40, 41],
  ag: [62, 8], n10: [58, 32], ad: [62, 56], bu: [80, 32],
} as const satisfies Record<string, Point>;

export type BaseSpot = keyof typeof base;

export const BOARD = { width: 100, height: 64, benchY: 73, base } as const;

export type Position = {
  /** Poste de la base occupé par le membre. */
  at?: BaseSpot;
  /** Point ajouté hors de la base (libéro, renard, tireur). */
  add?: Point;
  /** Abscisse sur le banc. */
  bench?: number;
  /** Trois postes cerclés (joue partout). */
  ghosts?: readonly BaseSpot[];
  /** Brassard de capitaine. */
  armband?: true;
  /** Sortie du tunnel dessinée au bord du terrain. */
  tunnel?: true;
  /** Passes en pointillés, d'un poste à l'autre (« add » = le point ajouté). */
  pass?: readonly (readonly [BaseSpot | "add", BaseSpot | "add"])[];
  /** Course en pointillés, point par point. */
  run?: readonly Point[];
  /** Joueurs du mur. */
  wall?: readonly Point[];
  /** Nom du poste au-dessus du maillot plutôt que dessous. */
  labelAbove?: true;
};

export const POSITIONS: Record<ProfileKey, Position> = {
  keeper: { at: "g" },
  loyal: { at: "dc1", armband: true },
  nostalgic: { add: [11, 32] },
  curator: { at: "m1" },
  third: { at: "m2", pass: [["dc2", "n10"], ["n10", "m2"]] },
  printer: { at: "n10" },
  away: { at: "ag" },
  newcomer: { at: "ad", run: [[62, 56], [88, 52]] },
  pro: { at: "bu" },
  gifted: { add: [90, 28], pass: [["ag", "add"], ["ad", "add"], ["n10", "add"]] },
  special: { add: [68, 24], wall: [[76, 27], [76.4, 31], [76.8, 35]], labelAbove: true },
  globetrotter: { at: "m2", run: [[18, 54], [40, 41], [62, 30], [86, 12]] },
  allrounder: { ghosts: ["lg", "m1", "ad"] },
  daredevil: { bench: 72 },
  national: { bench: 30 },
  autograph: { bench: 50, tunnel: true },
};

/** Où poser le maillot : le poste, le point ajouté, le banc, ou le milieu pour « joue partout ». */
export function positionSpot(key: ProfileKey): { point: Point; bench: boolean } {
  const p = POSITIONS[key];
  if (p.bench !== undefined) return { point: [p.bench, BOARD.benchY], bench: true };
  if (p.add) return { point: p.add, bench: false };
  return { point: BOARD.base[p.at ?? "m1"], bench: false };
}
