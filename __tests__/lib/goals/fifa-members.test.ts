import { describe, it, expect } from "vitest";
import { FIFA_MEMBERS, FIFA_MEMBER_COUNT } from "@/lib/goals/fifa-members";

describe("membres de la FIFA", () => {
  it("compte 211 membres", () => {
    expect(FIFA_MEMBERS.length).toBe(211);
    expect(FIFA_MEMBER_COUNT).toBe(211);
  });

  it("a des codes FIFA uniques de 3 lettres majuscules", () => {
    const codes = FIFA_MEMBERS.map((m) => m.code);
    expect(codes.filter((c) => !/^[A-Z]{3}$/.test(c))).toEqual([]);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("répartit les membres par confédération comme la FIFA", () => {
    const count: Record<string, number> = {};
    for (const m of FIFA_MEMBERS) count[m.confederation] = (count[m.confederation] ?? 0) + 1;
    expect(count).toEqual({ UEFA: 55, CAF: 54, AFC: 46, CONCACAF: 35, CONMEBOL: 10, OFC: 11 });
  });

  it("relie chaque sélection du catalogue une seule fois", () => {
    const ids = FIFA_MEMBERS.flatMap((m) => (m.clubId ? [m.clubId] : []));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("laisse 19 membres sans sélection au catalogue", () => {
    expect(FIFA_MEMBERS.filter((m) => m.clubId === null).map((m) => m.code).sort()).toEqual(
      ["AIA", "ARU", "ATG", "BAH", "BDI", "BER", "CAY", "CGO", "CUB", "DMA", "GRN", "LCA", "MSR", "PUR", "SKN", "TCA", "VGB", "VIN", "VIR"]
    );
  });

  it("n'inclut pas les sélections du catalogue qui ne sont pas membres de la FIFA", () => {
    const ids = new Set(FIFA_MEMBERS.map((m) => m.clubId));
    expect(["guadeloupe", "martinique", "iles-mariannes-du-nord"].filter((id) => ids.has(id))).toEqual([]);
  });
});
