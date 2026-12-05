import { describe, expect, it } from "vitest";
import { clubScreenColors, scarfColors, contrastRatio } from "@/lib/recap/color";

const NIGHT = "#0A1428";
const WHITE = "#FFFFFF";

describe("contrastRatio", () => {
  it("vaut 21 entre le noir et le blanc", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
  });
});

describe("clubScreenColors", () => {
  it.each([
    ["blanc", "#FFFFFF"],
    ["jaune", "#FFD700"],
  ])("remplace un fond %s par le bleu nuit, avec la couleur du club en bandeau", (_, color) => {
    expect(clubScreenColors(color)).toEqual({ background: NIGHT, text: WHITE, band: color });
  });

  it.each([
    ["bleu ciel", "#6CABDD"],
    ["vert", "#00843D"],
    ["noir", "#000000"],
    ["rouge", "#C8102E"],
  ])("garde un fond %s avec un texte lisible", (_, color) => {
    const colors = clubScreenColors(color);
    expect(colors.background).toBe(color);
    expect(colors.band).toBeNull();
    expect(contrastRatio(colors.background, colors.text)).toBeGreaterThanOrEqual(4.2);
  });

  it("choisit le texte bleu nuit sur le bleu ciel", () => {
    expect(clubScreenColors("#6CABDD").text).toBe(NIGHT);
  });

  it("atteint 4,2 sur toutes les couleurs, en pas de 17", () => {
    const steps = Array.from({ length: 16 }, (_, i) => (i * 17).toString(16).padStart(2, "0"));
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const { background, text } = clubScreenColors(`#${r}${g}${b}`);
      expect(contrastRatio(background, text)).toBeGreaterThanOrEqual(4.2);
    }
  });

  it.each(["", "rouge", "#12", "url(x)"])("ignore la valeur invalide %j", (color) => {
    expect(clubScreenColors(color)).toEqual({ background: NIGHT, text: WHITE, band: null });
  });

  it("accepte le format court et rend des majuscules", () => {
    expect(clubScreenColors("#000").background).toBe("#000000");
  });
});

describe("scarfColors", () => {
  it("prend la couleur du club et le texte le plus lisible", () => {
    expect(scarfColors("#1e4a8c")).toEqual({ body: "#1E4A8C", text: "#FFFFFF", band: null });
  });

  it("pose le nom sur une bande bleu nuit quand la couleur est claire", () => {
    expect(scarfColors("#FFFFFF")).toEqual({ body: "#FFFFFF", text: "#FFFFFF", band: "#0A1428" });
  });

  it("tricote une écharpe bordeaux quand la couleur est illisible", () => {
    expect(scarfColors("bleu")).toEqual({ body: "#5C1A2B", text: "#FFFFFF", band: null });
  });
});
