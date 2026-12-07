import sharp from "sharp";
import { isLightColor } from "@/lib/color-contrast";

// Détourage des photos du catalogue, fait à l'avance par scripts/recap/build-cutouts.ts.
// Un refus n'est pas grave : le récap affiche la photo dans un cadre blanc.

// Seuils réglés le 30/11/2026 sur 134 photos du catalogue.

/** Pixel de fond : ses trois couleurs valent au moins ce seuil. */
const WHITE_MIN = 243;
/** Un fond plus gris, trop proche de WHITE_MIN, laisse un contour en dents de scie. */
const CLEAN_WHITE_MIN = 250;
/** Le fond d'une photo détourée en studio est d'un blanc pur, pas un flocage ni un col. */
const PURE_WHITE_MIN = 254;
/** Les photos plus grandes sont réduites avant l'analyse (certaines font 5 000 px). */
const WORK_SIZE = 1500;
const OUTPUT_SIZE = 1000;
/** Contour retiré, en pixels : le flou entre le fond et le maillot fait jusqu'à 4 px. */
const ERODE = 4;
const SOFTEN = 0.8;

/** Sous la moitié, le fond n'est pas blanc. Au-dessus, c'est le maillot qui touche le bord. */
const MIN_CLEAN_BORDER = 0.5;
const MIN_WHITE_BORDER = 0.995;
const MIN_COVERAGE = 0.2;
const MAX_COVERAGE = 0.85;

/** Contour clair : une manche blanche se confond avec le fond, même si le centre est foncé. */
const LIGHT_EDGE_MIN = 225;
const EDGE_DEPTH = 4;
const MAX_LIGHT_EDGE = 0.15;

/**
 * Ombre portée ou liseré trop large : le bord reste pâle après le retrait du contour.
 * Mesuré : 45 à 69 % pour une ombre, 28 % au plus pour un bon détourage.
 */
const PALE_EDGE_MIN = 200;
const MAX_PALE_EDGE = 0.35;

/**
 * Fond enfermé entre une manche longue et le corps : zone d'au moins 0,05 % de la photo, en
 * majorité d'un blanc pur. Mesuré : 68 à 80 % de blanc pur dans ces trous, 24 % au plus ailleurs.
 */
const HOLE_MIN_SIZE = 0.0005;
const HOLE_MIN_PURE = 0.5;

/** Morceau séparé du maillot (étiquette, manche déchirée), par rapport au maillot. */
const MAX_PIECE = 0.001;

export type CutoutRefusal =
  | "NO_COLOR"
  | "LIGHT_COLOR"
  | "BACKGROUND"
  | "EDGE"
  | "COVERAGE"
  | "LIGHT_EDGE"
  | "HALO"
  | "HOLE"
  | "PIECES"
  /** Détourage par IA : trop de pixels ni fond ni maillot, le modèle hésite. */
  | "SOFT";

// Secours par IA (BiRefNet), pour les photos refusées ci-dessus. Le masque vient de
// scripts/recap/ai-mask.py ; les contrôles propres au fond blanc (couleur claire, contour
// clair, ombre, fond enfermé) ne s'appliquent pas, ceux du maillot restent.

/** Pixel du masque compté comme maillot. */
const AI_SOLID = 128;
/** Bornes d'un pixel hésitant : ni fond (< 26) ni maillot (> 229). */
const AI_SOFT_MIN = 26;
const AI_SOFT_MAX = 229;
/** Part des bords tenue par le maillot : au-delà, il est coupé par le cadre. */
const MAX_AI_BORDER_TOUCH = 0.005;
/** Part des pixels visibles qui hésitent. Un bon masque n'a que son contour, 2 à 3 %. */
const MAX_AI_SOFT = 0.08;

export type CutoutResult =
  | { accepted: true; webp: Buffer }
  | { accepted: false; reason: CutoutRefusal };

/** Un maillot clair se confond avec le fond blanc : son détourage le troue. */
function colorRefusal(mainColor: string | null): CutoutRefusal | null {
  if (!mainColor || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(mainColor)) return "NO_COLOR";
  return isLightColor(mainColor) ? "LIGHT_COLOR" : null;
}

export function cutoutDecision(input: {
  mainColor: string | null;
  /** Part des quatre bords assez blanche pour un détourage net. */
  cleanBorder: number;
  /** Part des quatre bords reconnue comme du fond. */
  whiteBorder: number;
  /** Part de la photo gardée. */
  coverage: number;
  /** Part claire du contour. */
  lightEdge: number;
  /** Part pâle du bord qui reste après le retrait du contour. */
  paleEdge: number;
  hasHole: boolean;
  hasPieces: boolean;
}): CutoutRefusal | null {
  const color = colorRefusal(input.mainColor);
  if (color) return color;
  if (input.cleanBorder < MIN_CLEAN_BORDER) return "BACKGROUND";
  if (input.whiteBorder < MIN_WHITE_BORDER) return "EDGE";
  if (input.coverage < MIN_COVERAGE || input.coverage > MAX_COVERAGE) return "COVERAGE";
  if (input.lightEdge > MAX_LIGHT_EDGE) return "LIGHT_EDGE";
  if (input.paleEdge > MAX_PALE_EDGE) return "HALO";
  if (input.hasHole) return "HOLE";
  if (input.hasPieces) return "PIECES";
  return null;
}

export function aiCutoutDecision(input: {
  /** Part de la photo gardée. */
  coverage: number;
  /** Part des quatre bords tenue par le maillot. */
  borderTouch: number;
  /** Part des pixels visibles ni fond ni maillot. */
  softShare: number;
  hasPieces: boolean;
}): CutoutRefusal | null {
  if (input.coverage < MIN_COVERAGE || input.coverage > MAX_COVERAGE) return "COVERAGE";
  if (input.borderTouch > MAX_AI_BORDER_TOUCH) return "EDGE";
  if (input.softShare > MAX_AI_SOFT) return "SOFT";
  if (input.hasPieces) return "PIECES";
  return null;
}

/** Valeur la plus basse des trois couleurs : proche de 255 seulement pour du blanc. */
function whiteness(rgb: Buffer, size: number): Uint8Array {
  const white = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    white[i] = Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  }
  return white;
}

/** Marque avec `label` les pixels reliés aux départs qui passent le test. Renvoie leur nombre. */
function fill(
  labels: Uint32Array,
  width: number,
  starts: number[],
  label: number,
  matches: (i: number) => boolean
): number {
  const size = labels.length;
  const stack: number[] = [];
  let count = 0;
  const visit = (i: number) => {
    if (labels[i] !== 0 || !matches(i)) return;
    labels[i] = label;
    count++;
    stack.push(i);
  };
  starts.forEach(visit);
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < size - width) visit(i + width);
  }
  return count;
}

function borderPixels(width: number, height: number): number[] {
  const size = width * height;
  const border: number[] = [];
  for (let x = 0; x < width; x++) border.push(x, size - width + x);
  for (let y = 1; y < height - 1; y++) border.push(y * width, y * width + width - 1);
  return border;
}

function hasEnclosedBackground(
  background: Uint32Array,
  white: Uint8Array,
  width: number
): boolean {
  const labels = background.slice();
  const size = labels.length;
  let label = 1;
  for (let start = 0; start < size; start++) {
    if (labels[start] !== 0 || white[start] < CLEAN_WHITE_MIN) continue;
    label++;
    const count = fill(labels, width, [start], label, (i) => white[i] >= CLEAN_WHITE_MIN);
    if (count < size * HOLE_MIN_SIZE) continue;
    let pure = 0;
    for (let i = start; i < size; i++) {
      if (labels[i] === label && white[i] >= PURE_WHITE_MIN) pure++;
    }
    if (pure >= count * HOLE_MIN_PURE) return true;
  }
  return false;
}

/** Part des pixels situés à exactement `depth` pixels du fond qui valent au moins `min`. */
function edgeShare(
  background: Uint32Array,
  white: Uint8Array,
  width: number,
  height: number,
  depth: number,
  min: number
): number {
  const outer = erodedAlpha(background, width, height, depth - 1);
  const inner = erodedAlpha(background, width, height, depth);
  let edge = 0;
  let light = 0;
  for (let i = 0; i < white.length; i++) {
    if (outer[i] === 0 || inner[i] !== 0) continue;
    edge++;
    if (white[i] >= min) light++;
  }
  return edge === 0 ? 1 : light / edge;
}

/** Ne garde que le plus grand morceau. Renvoie vrai si un autre était trop grand pour un point isolé. */
function keepLargestPiece(alpha: Buffer, width: number): boolean {
  const labels = new Uint32Array(alpha.length);
  const sizes: number[] = [0];
  for (let start = 0; start < alpha.length; start++) {
    if (labels[start] !== 0 || alpha[start] === 0) continue;
    sizes.push(fill(labels, width, [start], sizes.length, (i) => alpha[i] !== 0));
  }
  const largest = sizes.reduce((best, n, label) => (n > sizes[best] ? label : best), 0);
  for (let i = 0; i < alpha.length; i++) {
    if (labels[i] !== largest) alpha[i] = 0;
  }
  return sizes.some((n, label) => label !== largest && n > sizes[largest] * MAX_PIECE);
}

/** Opacité : 0 sur le fond et jusqu'à `depth` pixels de lui, 255 ailleurs. */
function erodedAlpha(
  background: Uint32Array,
  width: number,
  height: number,
  depth: number
): Buffer {
  const alpha = Buffer.alloc(width * height, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!background[y * width + x]) continue;
      const left = Math.max(0, x - depth);
      const right = Math.min(width - 1, x + depth);
      for (let ny = Math.max(0, y - depth); ny <= Math.min(height - 1, y + depth); ny++) {
        alpha.fill(0, ny * width + left, ny * width + right + 1);
      }
    }
  }
  return alpha;
}

export async function cutoutJersey(
  image: Buffer,
  mainColor: string | null
): Promise<CutoutResult> {
  const color = colorRefusal(mainColor);
  if (color) return { accepted: false, reason: color };

  const { data: rgb, info } = await sharp(image)
    .rotate()
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .resize(WORK_SIZE, WORK_SIZE, { fit: "inside", withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;

  const size = width * height;
  const white = whiteness(rgb, size);
  const border = borderPixels(width, height);
  const borderShare = (min: number) => border.filter((i) => white[i] >= min).length / border.length;

  // Fond = pixels presque blancs reliés au bord. Le blanc intérieur (sponsor, bandes) est gardé.
  const background = new Uint32Array(size);
  const removed = fill(background, width, border, 1, (i) => white[i] >= WHITE_MIN);
  const eroded = erodedAlpha(background, width, height, ERODE);
  const reason = cutoutDecision({
    mainColor,
    cleanBorder: borderShare(CLEAN_WHITE_MIN),
    whiteBorder: borderShare(WHITE_MIN),
    coverage: 1 - removed / size,
    lightEdge: edgeShare(background, white, width, height, EDGE_DEPTH, LIGHT_EDGE_MIN),
    paleEdge: edgeShare(background, white, width, height, ERODE + 1, PALE_EDGE_MIN),
    hasHole: hasEnclosedBackground(background, white, width),
    hasPieces: keepLargestPiece(eroded, width),
  });
  if (reason) return { accepted: false, reason };

  const alpha = await sharp(eroded, { raw: { width, height, channels: 1 } })
    .blur(SOFTEN)
    .extractChannel(0)
    .raw()
    .toBuffer();
  return { accepted: true, webp: await encodeCutout(rgb, alpha, width, height) };
}

/** Photo et opacité de même taille : WebP recadré sur le maillot. */
async function encodeCutout(rgb: Buffer, alpha: Buffer, width: number, height: number): Promise<Buffer> {
  // Deux étapes : sharp applique trim avant joinChannel dans un même appel.
  const cut = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
  const webp = await sharp(cut)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
    .resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 95 })
    .toBuffer();
  return webp;
}

/**
 * Détourage à partir du masque de l'IA (niveaux de gris, taille de la photo, 255 = maillot).
 * Un refus laisse la photo sans détourage, comme pour le détourage classique.
 */
export async function cutoutFromMask(image: Buffer, mask: Buffer): Promise<CutoutResult> {
  const photoMeta = await sharp(image).rotate().metadata();
  const maskMeta = await sharp(mask).metadata();
  const [pw, ph] = photoMeta.orientation && photoMeta.orientation >= 5
    ? [photoMeta.height, photoMeta.width]
    : [photoMeta.width, photoMeta.height];
  if (pw !== maskMeta.width || ph !== maskMeta.height) {
    throw new Error("le masque n'a pas la taille de la photo");
  }

  const { data: rgb, info } = await sharp(image)
    .rotate()
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .resize(WORK_SIZE, WORK_SIZE, { fit: "inside", withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = await sharp(mask)
    .greyscale()
    .resize(width, height, { fit: "fill" })
    .extractChannel(0)
    .raw()
    .toBuffer();

  const size = width * height;
  const solid = Buffer.alloc(size);
  let visible = 0;
  let soft = 0;
  for (let i = 0; i < size; i++) {
    if (alpha[i] >= AI_SOLID) solid[i] = 255;
    if (alpha[i] >= AI_SOFT_MIN) visible++;
    if (alpha[i] >= AI_SOFT_MIN && alpha[i] <= AI_SOFT_MAX) soft++;
  }
  const border = borderPixels(width, height);
  const borderTouch = border.filter((i) => solid[i] !== 0).length / border.length;
  const kept = Buffer.from(solid);
  const hasPieces = keepLargestPiece(kept, width);
  let coverage = 0;
  for (let i = 0; i < size; i++) if (kept[i] !== 0) coverage++;

  const reason = aiCutoutDecision({
    coverage: coverage / size,
    borderTouch,
    softShare: visible === 0 ? 1 : soft / visible,
    hasPieces,
  });
  if (reason) return { accepted: false, reason };

  // Le contour adouci du modèle est gardé près du maillot ; ailleurs (points isolés effacés et
  // leur halo), tout devient transparent.
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < size; i++) {
    if (kept[i] === 0) continue;
    const x = i % width;
    const y = (i - x) / width;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const margin = ERODE;
  for (let i = 0; i < size; i++) {
    const x = i % width;
    const y = (i - x) / width;
    const near = x >= left - margin && x <= right + margin && y >= top - margin && y <= bottom + margin;
    if (!near || (solid[i] !== 0 && kept[i] === 0)) alpha[i] = 0;
  }
  return { accepted: true, webp: await encodeCutout(rgb, alpha, width, height) };
}
