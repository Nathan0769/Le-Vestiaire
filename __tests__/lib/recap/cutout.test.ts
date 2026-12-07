// @vitest-environment node
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { aiCutoutDecision, cutoutDecision, cutoutFromMask, cutoutJersey } from "@/lib/recap/cutout";

type Box = { x: number; y: number; w: number; h: number; color: string };

/** Photo de 400 x 400 : des rectangles sur un fond uni. */
async function photo(boxes: Box[], background = "#ffffff"): Promise<Buffer> {
  const rects = boxes
    .map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.color}"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${background}"/>${rects}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
}

const NAVY = "#14286e";
const SHIRT: Box = { x: 80, y: 60, w: 240, h: 280, color: NAVY };

async function reason(image: Buffer, mainColor: string | null = NAVY) {
  const result = await cutoutJersey(image, mainColor);
  return result.accepted ? null : result.reason;
}

/** Opacité du pixel placé à cette part de la largeur et de la hauteur. */
async function alphaAt(webp: Buffer, fx: number, fy: number): Promise<number> {
  const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const x = Math.floor((info.width - 1) * fx);
  const y = Math.floor((info.height - 1) * fy);
  return data[(y * info.width + x) * 4 + 3];
}

describe("cutoutDecision", () => {
  const good = {
    mainColor: NAVY,
    cleanBorder: 1,
    whiteBorder: 1,
    coverage: 0.5,
    lightEdge: 0,
    paleEdge: 0,
    hasHole: false,
    hasPieces: false,
  };

  it("accepte un maillot foncé sur fond blanc", () => {
    expect(cutoutDecision(good)).toBeNull();
  });

  it("refuse une couleur absente", () => {
    expect(cutoutDecision({ ...good, mainColor: null })).toBe("NO_COLOR");
  });

  it("refuse une couleur illisible", () => {
    expect(cutoutDecision({ ...good, mainColor: "bleu" })).toBe("NO_COLOR");
  });

  it("refuse une couleur claire", () => {
    expect(cutoutDecision({ ...good, mainColor: "#fafafa" })).toBe("LIGHT_COLOR");
  });

  it("accepte 20 et 85 % de surface, refuse au-delà", () => {
    const at = (coverage: number) => cutoutDecision({ ...good, coverage });
    expect([at(0.2), at(0.85)]).toEqual([null, null]);
    expect([at(0.199), at(0.851)]).toEqual(["COVERAGE", "COVERAGE"]);
  });

  it("accepte 15 % de contour clair, refuse au-delà", () => {
    const at = (lightEdge: number) => cutoutDecision({ ...good, lightEdge });
    expect([at(0.15), at(0.151)]).toEqual([null, "LIGHT_EDGE"]);
  });

  it("accepte 35 % de bord pâle après le retrait du contour, refuse au-delà", () => {
    const at = (paleEdge: number) => cutoutDecision({ ...good, paleEdge });
    expect([at(0.35), at(0.351)]).toEqual([null, "HALO"]);
  });
});

describe("cutoutJersey", () => {
  it("rend un WebP dont le maillot remplit l'image", async () => {
    const result = await cutoutJersey(await photo([SHIRT]), NAVY);
    if (!result.accepted) throw new Error(result.reason);
    const meta = await sharp(result.webp).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.hasAlpha).toBe(true);
    // 240 x 280 moins 4 px de contour de chaque côté, plus 2 px d'adoucissement au plus
    expect(meta.width!).toBeGreaterThanOrEqual(232);
    expect(meta.width!).toBeLessThanOrEqual(236);
    expect(meta.height!).toBeGreaterThanOrEqual(272);
    expect(meta.height!).toBeLessThanOrEqual(276);
  });

  it("rend le fond transparent, même entre deux manches", async () => {
    const sleeves = [SHIRT, { x: 30, y: 60, w: 30, h: 200, color: NAVY }, { x: 30, y: 60, w: 60, h: 30, color: NAVY }];
    const result = await cutoutJersey(await photo(sleeves), NAVY);
    if (!result.accepted) throw new Error(result.reason);
    // x = 70 dans la photo : entre la manche et le corps, ouvert vers le bas
    expect(await alphaAt(result.webp, 40 / 290, 0.5)).toBe(0);
    expect(await alphaAt(result.webp, 0.6, 0.5)).toBe(255);
  });

  it("garde le blanc intérieur non relié au bord", async () => {
    // Un flocage photographié n'est jamais d'un blanc pur, contrairement au fond.
    const sponsor = { x: 160, y: 160, w: 80, h: 80, color: "#fbfbfb" };
    const result = await cutoutJersey(await photo([SHIRT, sponsor]), NAVY);
    if (!result.accepted) throw new Error(result.reason);
    expect(await alphaAt(result.webp, 0.5, 0.5)).toBe(255);
  });

  it("traite un fond transparent comme un fond blanc", async () => {
    const body = await sharp({ create: { width: 240, height: 280, channels: 4, background: NAVY } }).png().toBuffer();
    const image = await sharp({ create: { width: 400, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: body, left: 80, top: 60 }])
      .png()
      .toBuffer();
    expect(await reason(image)).toBeNull();
  });

  it("refuse un fond gris", async () => {
    expect(await reason(await photo([SHIRT], "#ebebeb"))).toBe("BACKGROUND");
  });

  it("refuse un fond presque blanc, qui laisse un contour en dents de scie", async () => {
    expect(await reason(await photo([SHIRT], "#f5f5f5"))).toBe("BACKGROUND");
  });

  it("refuse un morceau de fond enfermé entre une manche longue et le corps", async () => {
    const gap = { x: 100, y: 180, w: 20, h: 40, color: "#ffffff" };
    expect(await reason(await photo([SHIRT, gap]))).toBe("HOLE");
  });

  it("refuse un contour trop clair, même si le centre est foncé", async () => {
    const sleeve = { x: 40, y: 60, w: 40, h: 120, color: "#f0f0f0" };
    expect(await reason(await photo([SHIRT, sleeve]))).toBe("LIGHT_EDGE");
  });

  it("accepte une petite partie claire sur le contour", async () => {
    const stripe = { x: 80, y: 150, w: 40, h: 20, color: "#f0f0f0" };
    expect(await reason(await photo([SHIRT, stripe]))).toBeNull();
  });

  it("refuse une ombre portée autour du maillot", async () => {
    const shadow = { x: 70, y: 50, w: 260, h: 300, color: "#d2d2d2" };
    expect(await reason(await photo([shadow, SHIRT]))).toBe("HALO");
  });

  it("retire un liseré clair de 3 px", async () => {
    const outline = { x: 77, y: 57, w: 246, h: 286, color: "#d2d2d2" };
    const result = await cutoutJersey(await photo([outline, SHIRT]), NAVY);
    if (!result.accepted) throw new Error(result.reason);
    const { data, info } = await sharp(result.webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const middle = Math.floor(info.height / 2) * info.width;
    const reds = Array.from({ length: 8 }, (_, x) => (middle + x) * 4)
      .filter((i) => data[i + 3] > 128)
      .map((i) => data[i]);
    expect(Math.max(...reds)).toBeLessThan(100);
  });

  it("refuse un objet posé à côté du maillot", async () => {
    const tag = { x: 345, y: 200, w: 20, h: 40, color: "#555555" };
    expect(await reason(await photo([SHIRT, tag]))).toBe("PIECES");
  });

  it("efface un point isolé sans refuser le maillot", async () => {
    const speck = { x: 350, y: 200, w: 8, h: 8, color: "#555555" };
    const result = await cutoutJersey(await photo([SHIRT, speck]), NAVY);
    if (!result.accepted) throw new Error(result.reason);
    // Gardé, le point élargirait l'image jusqu'à lui
    const { width } = await sharp(result.webp).metadata();
    expect(width!).toBeLessThanOrEqual(240);
  });

  it("refuse un maillot qui touche le bord", async () => {
    expect(await reason(await photo([{ ...SHIRT, y: 120 }]))).toBe("EDGE");
  });

  it("refuse un maillot trop petit", async () => {
    expect(await reason(await photo([{ ...SHIRT, w: 100, h: 100 }]))).toBe("COVERAGE");
  });

  it("refuse une couleur claire avant de lire l'image", async () => {
    expect(await reason(Buffer.from("pas une image"), "#ffffff")).toBe("LIGHT_COLOR");
  });
});

/** Masque de 400 x 400 rendu par l'IA : des rectangles gris (0 = fond, 255 = maillot) sur du noir. */
async function mask(boxes: { x: number; y: number; w: number; h: number; level?: number }[]): Promise<Buffer> {
  const rects = boxes
    .map((b) => {
      const v = b.level ?? 255;
      return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="rgb(${v},${v},${v})"/>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#000"/>${rects}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().greyscale().png().toBuffer();
}

describe("aiCutoutDecision", () => {
  const good = { coverage: 0.5, borderTouch: 0, softShare: 0.02, hasPieces: false };

  it("accepte un masque net, au milieu de la photo", () => {
    expect(aiCutoutDecision(good)).toBeNull();
  });

  it("garde les seuils de surface du détourage classique", () => {
    const at = (coverage: number) => aiCutoutDecision({ ...good, coverage });
    expect([at(0.2), at(0.85), at(0.199), at(0.851)]).toEqual([null, null, "COVERAGE", "COVERAGE"]);
  });

  it("refuse un maillot coupé par le bord de la photo", () => {
    const at = (borderTouch: number) => aiCutoutDecision({ ...good, borderTouch });
    expect([at(0.005), at(0.006)]).toEqual([null, "EDGE"]);
  });

  it("refuse un masque hésitant : trop de pixels ni fond ni maillot", () => {
    const at = (softShare: number) => aiCutoutDecision({ ...good, softShare });
    expect([at(0.08), at(0.081)]).toEqual([null, "SOFT"]);
  });

  it("refuse un morceau séparé", () => {
    expect(aiCutoutDecision({ ...good, hasPieces: true })).toBe("PIECES");
  });
});

describe("cutoutFromMask", () => {
  // Un maillot blanc : refusé par le détourage classique, c'est le cas que l'IA rattrape.
  const WHITE_SHIRT: Box = { ...SHIRT, color: "#f4f4f4" };
  const body = { x: 80, y: 60, w: 240, h: 280 };

  it("détoure un maillot blanc avec le masque de l'IA", async () => {
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([body]));
    if (!result.accepted) throw new Error(result.reason);
    expect(await alphaAt(result.webp, 0.5, 0.5)).toBe(255);
    expect((await sharp(result.webp).metadata()).width).toBe(240);
  });

  it("rend transparent ce que le masque donne comme fond", async () => {
    const hole = { x: 180, y: 160, w: 40, h: 40, level: 0 };
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([body, hole]));
    if (!result.accepted) throw new Error(result.reason);
    expect(await alphaAt(result.webp, 0.5, 0.5)).toBe(0);
  });

  it("refuse un masque qui touche le bord", async () => {
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([{ ...body, y: 120 }]));
    expect(result).toEqual({ accepted: false, reason: "EDGE" });
  });

  it("refuse un masque hésitant", async () => {
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([{ ...body, level: 128 }]));
    expect(result).toEqual({ accepted: false, reason: "SOFT" });
  });

  it("refuse un objet séparé du maillot", async () => {
    const tag = { x: 340, y: 180, w: 30, h: 30 };
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([body, tag]));
    expect(result).toEqual({ accepted: false, reason: "PIECES" });
  });

  it("refuse un masque presque vide", async () => {
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([{ x: 150, y: 150, w: 60, h: 60 }]));
    expect(result).toEqual({ accepted: false, reason: "COVERAGE" });
  });

  it("efface un point isolé et son halo sans élargir l'image", async () => {
    const speck = { x: 350, y: 200, w: 6, h: 6 };
    const halo = { x: 344, y: 194, w: 18, h: 18, level: 60 };
    const result = await cutoutFromMask(await photo([WHITE_SHIRT]), await mask([body, halo, speck]));
    if (!result.accepted) throw new Error(result.reason);
    expect((await sharp(result.webp).metadata()).width!).toBeLessThanOrEqual(250);
  });

  it("refuse un masque qui n'a pas la taille de la photo", async () => {
    const small = await sharp(await mask([body])).resize(200, 200).png().toBuffer();
    await expect(cutoutFromMask(await photo([WHITE_SHIRT]), small)).rejects.toThrow("taille");
  });
});
