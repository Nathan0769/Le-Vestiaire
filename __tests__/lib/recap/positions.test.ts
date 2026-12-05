import { describe, it, expect } from "vitest";
import { PROFILE_KEYS } from "@/lib/recap/schema";
import { BOARD, POSITIONS, positionSpot, type Point } from "@/lib/recap/positions";

const onPitch = ([x, y]: Point) => x >= 0 && x <= BOARD.width && y >= 0 && y <= BOARD.height;

describe("POSITIONS", () => {
  it("a un poste pour chacun des 16 profils, et rien d'autre", () => {
    expect(Object.keys(POSITIONS).sort()).toEqual([...PROFILE_KEYS].sort());
  });

  it("place chaque profil d'une seule façon : un poste, un point ajouté, le banc ou trois postes cerclés", () => {
    for (const key of PROFILE_KEYS) {
      const p = POSITIONS[key];
      const ways = [p.at, p.add, p.bench, p.ghosts].filter((w) => w !== undefined);
      expect(ways, key).toHaveLength(1);
    }
  });

  it("garde tous les points sur le terrain et tous les postes nommés dans la base", () => {
    const bases = Object.values(BOARD.base);
    expect(bases.every(onPitch)).toBe(true);
    for (const key of PROFILE_KEYS) {
      const p = POSITIONS[key];
      const named = [p.at, ...(p.ghosts ?? []), ...(p.pass ?? []).flat()].filter((k) => k !== undefined && k !== "add");
      for (const k of named) expect(BOARD.base, `${key} : ${k}`).toHaveProperty(k as string);
      const points = [p.add, ...(p.run ?? []), ...(p.wall ?? [])].filter((pt): pt is Point => pt !== undefined);
      expect(points.every(onPitch), key).toBe(true);
      if (p.bench !== undefined) expect(p.bench > 0 && p.bench < BOARD.width, key).toBe(true);
    }
  });

  it("n'utilise « add » dans une passe que si le profil a un point ajouté", () => {
    for (const key of PROFILE_KEYS) {
      const p = POSITIONS[key];
      if ((p.pass ?? []).flat().includes("add")) expect(p.add, key).toBeDefined();
    }
  });
});

describe("positionSpot", () => {
  it("donne le point du poste, du point ajouté ou du banc", () => {
    expect(positionSpot("keeper")).toEqual({ point: BOARD.base.g, bench: false });
    expect(positionSpot("gifted")).toEqual({ point: POSITIONS.gifted.add, bench: false });
    expect(positionSpot("daredevil")).toEqual({ point: [72, BOARD.benchY], bench: true });
  });

  it("pose le maillot au milieu de terrain pour « joue partout »", () => {
    expect(positionSpot("allrounder")).toEqual({ point: BOARD.base.m1, bench: false });
  });
});
