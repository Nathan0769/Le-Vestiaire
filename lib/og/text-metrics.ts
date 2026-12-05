// Largeur des textes dans les polices TTF des images, pour choisir une taille et des retours à la
// ligne avant le rendu : Satori ne dit pas si un texte déborde. Lit les tables head, hhea, hmtx et
// cmap (formats 4 et 12). Le crénage est ignoré : il ne fait que rapprocher les lettres.

export type FontMetrics = {
  /** Largeur en pixels de `text` à la taille `size`. */
  width: (text: string, size: number) => number;
  /** Vrai si la police a un dessin pour chaque caractère (espaces exceptés). */
  hasGlyphs: (text: string) => boolean;
};

function tables(font: Buffer): Map<string, number> {
  const offsets = new Map<string, number>();
  const count = font.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const entry = 12 + i * 16;
    offsets.set(font.toString("latin1", entry, entry + 4), font.readUInt32BE(entry + 8));
  }
  return offsets;
}

/** Caractère vers numéro de dessin, depuis la sous-table Unicode de cmap. */
function readCmap(font: Buffer, cmap: number): Map<number, number> {
  const glyphs = new Map<number, number>();
  const count = font.readUInt16BE(cmap + 2);
  const subtables = Array.from({ length: count }, (_, i) => ({
    platform: font.readUInt16BE(cmap + 4 + i * 8),
    encoding: font.readUInt16BE(cmap + 6 + i * 8),
    offset: cmap + font.readUInt32BE(cmap + 8 + i * 8),
  }));
  const pick =
    subtables.find((t) => t.platform === 3 && t.encoding === 10) ??
    subtables.find((t) => t.platform === 3 && t.encoding === 1) ??
    subtables.find((t) => t.platform === 0);
  if (!pick) return glyphs;

  const at = pick.offset;
  const format = font.readUInt16BE(at);
  if (format === 12) {
    const groups = font.readUInt32BE(at + 12);
    for (let i = 0; i < groups; i++) {
      const g = at + 16 + i * 12;
      const [start, end, first] = [font.readUInt32BE(g), font.readUInt32BE(g + 4), font.readUInt32BE(g + 8)];
      for (let c = start; c <= end; c++) glyphs.set(c, first + c - start);
    }
  } else if (format === 4) {
    const segments = font.readUInt16BE(at + 6) / 2;
    const ends = at + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const ranges = deltas + segments * 2;
    for (let s = 0; s < segments; s++) {
      const end = font.readUInt16BE(ends + s * 2);
      const start = font.readUInt16BE(starts + s * 2);
      const delta = font.readInt16BE(deltas + s * 2);
      const range = font.readUInt16BE(ranges + s * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let glyph: number;
        if (range === 0) glyph = (c + delta) & 0xffff;
        else {
          const raw = font.readUInt16BE(ranges + s * 2 + range + (c - start) * 2);
          glyph = raw === 0 ? 0 : (raw + delta) & 0xffff;
        }
        if (glyph !== 0) glyphs.set(c, glyph);
      }
    }
  }
  return glyphs;
}

export function parseFontMetrics(font: Buffer): FontMetrics {
  const t = tables(font);
  const [head, hhea, hmtx, cmap] = ["head", "hhea", "hmtx", "cmap"].map((name) => {
    const offset = t.get(name);
    if (offset === undefined) throw new Error(`table ${name} absente`);
    return offset;
  });
  const unitsPerEm = font.readUInt16BE(head + 18);
  const metricsCount = font.readUInt16BE(hhea + 34);
  const glyphs = readCmap(font, cmap);
  // Au-delà de metricsCount, les dessins reprennent la dernière largeur.
  const advance = (glyph: number) => font.readUInt16BE(hmtx + Math.min(glyph, metricsCount - 1) * 4);

  return {
    width: (text, size) => {
      let units = 0;
      for (const char of text) units += advance(glyphs.get(char.codePointAt(0)!) ?? 0);
      return (units / unitsPerEm) * size;
    },
    hasGlyphs: (text) => [...text].every((char) => /\s/.test(char) || glyphs.has(char.codePointAt(0)!)),
  };
}
