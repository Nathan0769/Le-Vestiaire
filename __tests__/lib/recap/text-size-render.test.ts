// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { loadOgFonts } from "@/lib/og/fonts";
import { fontMetrics, type OgFontKey } from "@/lib/recap/text-size";

/** Largeur réellement dessinée par Satori : dernier pixel foncé de la ligne. */
async function renderedWidth(text: string, font: OgFontKey, size: number): Promise<number> {
  const family = font === "anton" ? "Anton" : font === "archivoNumber" ? "ArchivoNumber" : "Archivo";
  const weight = font === "archivoMedium" ? 500 : font === "anton" || font === "archivoNumber" ? 400 : 700;
  const element = createElement(
    "div",
    { style: { display: "flex", fontFamily: family, fontWeight: weight, fontSize: size, color: "#000000", backgroundColor: "#FFFFFF", whiteSpace: "nowrap" } },
    text
  );
  const png = Buffer.from(await new ImageResponse(element, { width: 2400, height: 300, fonts: await loadOgFonts() }).arrayBuffer());
  const { data, info } = await sharp(png).flatten({ background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
  let last = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 3] < 128) last = Math.max(last, x);
  }
  return last + 1;
}

describe("mesure des textes", () => {
  it.each([
    ["LACAZETTE", "anton" as const, 200],
    ["FLOQUEUR", "anton" as const, 200],
    ["Olympique Lyonnais Extérieur 2010-11.", "archivoBold" as const, 54],
    ["Cette année, il a fallu pousser les murs.", "archivoMedium" as const, 48],
    ["19\u00a0%", "archivoNumber" as const, 66],
    ["1\u00a0234", "archivoNumber" as const, 66],
  ])("mesure %s comme Satori le dessine", async (text, font, size) => {
    const measured = fontMetrics(font).width(text, size);
    const rendered = await renderedWidth(text, font, size);
    // Jamais plus étroit que le rendu, et pas plus de 3 % de marge perdue.
    expect(measured).toBeGreaterThanOrEqual(rendered - 1);
    expect(measured).toBeLessThanOrEqual(rendered * 1.03 + 2);
  });
});
