// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseFontMetrics } from "@/lib/og/text-metrics";

const anton = parseFontMetrics(readFileSync("assets/fonts/Anton-Regular.ttf"));
const archivo = parseFontMetrics(readFileSync("assets/fonts/Archivo-Bold.ttf"));

describe("parseFontMetrics", () => {
  it("mesure une largeur proportionnelle à la taille et au texte", () => {
    const one = anton.width("A", 100);
    expect(one).toBeGreaterThan(20);
    expect(anton.width("AA", 100)).toBeCloseTo(2 * one, 5);
    expect(anton.width("A", 200)).toBeCloseTo(2 * one, 5);
  });

  it("distingue les lettres étroites et larges", () => {
    expect(anton.width("I", 100)).toBeLessThan(anton.width("M", 100));
  });

  it("donne Archivo plus large qu'Anton, police condensée", () => {
    expect(archivo.width("COLLECTION", 100)).toBeGreaterThan(anton.width("COLLECTION", 100));
  });

  it("reconnaît les caractères absents de la police", () => {
    expect(anton.hasGlyphs("Éàç ÑØ €")).toBe(true);
    expect(anton.hasGlyphs("足球")).toBe(false);
  });
});
