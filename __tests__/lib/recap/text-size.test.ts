// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fitText } from "@/lib/recap/text-size";

const SIZES = [160, 120, 96, 72, 56, 44, 36];
const fit = (text: string, maxLines = 2) => fitText(text, { font: "anton", width: 920, sizes: SIZES, maxLines });

describe("fitText", () => {
  it("donne la plus grande taille à un nom court, sur une ligne", () => {
    expect(fit("LYON")).toEqual({ size: 160, lines: ["LYON"] });
  });

  it("passe un nom de 40 caractères sur deux lignes, sans le couper", () => {
    const name = "BORUSSIA MÖNCHENGLADBACH FRAUEN U19 TEAM";
    expect(name).toHaveLength(40);
    const { size, lines } = fit(name);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.join(" ")).toBe(name);
    expect(size).toBeGreaterThanOrEqual(36);
    expect(size).toBeLessThan(160);
  });

  it("garde un grand montant en roupies sur une ligne", () => {
    const { size, lines } = fit("Rp 1.234.567.890", 1);
    expect(lines).toEqual(["Rp 1.234.567.890"]);
    expect(size).toBeGreaterThanOrEqual(36);
  });

  it("ne descend jamais sous la plus petite taille : il ajoute des lignes", () => {
    const { size, lines } = fit("TRÈS ".repeat(60).trim(), 2);
    expect(size).toBe(36);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join(" ")).toBe("TRÈS ".repeat(60).trim());
  });

  it("réduit la taille plutôt que de couper un mot, même si deux lignes sont permises", () => {
    const { size, lines } = fitText("FLOQUEUR", { font: "anton", width: 920, sizes: [300, 260, 220, 180], maxLines: 2 });
    expect(lines).toEqual(["FLOQUEUR"]);
    expect(size).toBeLessThan(300);
  });

  it("coupe un mot trop long pour une ligne entre deux lettres, sans rien perdre", () => {
    const word = "A".repeat(200);
    const { size, lines } = fit(word, 2);
    expect(size).toBe(36);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join("")).toBe(word);
  });
});
