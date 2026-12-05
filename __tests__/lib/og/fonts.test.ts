// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadOgFonts } from "@/lib/og/fonts";

describe("loadOgFonts", () => {
  it("charge Anton, Archivo Medium et Bold, et la police des chiffres, en TTF statiques", async () => {
    const fonts = await loadOgFonts();
    expect(fonts.map(({ name, weight, style }) => `${name} ${weight} ${style}`)).toEqual([
      "Anton 400 normal",
      "Archivo 500 normal",
      "Archivo 700 normal",
      "ArchivoNumber 400 normal",
    ]);
    // Signature d'un fichier TrueType : 00 01 00 00
    for (const { data } of fonts) expect(Buffer.from(data).readUInt32BE(0)).toBe(0x00010000);
  });

  it("ne relit pas les fichiers à chaque image", async () => {
    expect(await loadOgFonts()).toBe(await loadOgFonts());
  });
});
