import { readFileSync } from "node:fs";
import path from "node:path";
import { parseFontMetrics, type FontMetrics } from "@/lib/og/text-metrics";

// Taille et retours à la ligne des textes des images : jamais coupés, jamais sous la plus petite
// taille (36 px au moins, spec section 16). Le texte est mesuré tel qu'il sera affiché (majuscules
// comprises) : à l'appelant de le transformer avant.

const FILES = {
  anton: "Anton-Regular.ttf",
  archivoMedium: "Archivo-Medium.ttf",
  archivoBold: "Archivo-Bold.ttf",
  // Chiffres des phrases (spec §17) : instance de la police variable Archivo, graisse 800, largeur 62, italique.
  archivoNumber: "Archivo-CondensedExtraBoldItalic.ttf",
} as const;

export type OgFontKey = keyof typeof FILES;

const metrics = new Map<OgFontKey, FontMetrics>();

export function fontMetrics(font: OgFontKey): FontMetrics {
  let m = metrics.get(font);
  if (!m) {
    m = parseFontMetrics(readFileSync(path.join(process.cwd(), "assets/fonts", FILES[font])));
    metrics.set(font, m);
  }
  return m;
}

/**
 * Découpe en lignes de largeur `width` au plus. Un mot trop long est coupé entre deux lettres
 * (`split` vaut alors vrai) : seulement acceptable à la plus petite taille.
 */
function wrap(text: string, width: number, measure: (s: string) => number): { lines: string[]; split: boolean } {
  const lines: string[] = [];
  let split = false;
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    if (measure(word) > width) split = true;
    for (const char of word) {
      if (line && measure(line + char) > width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return { lines, split };
}

export function fitText(
  text: string,
  options: { font: OgFontKey; width: number; sizes: readonly number[]; maxLines: number }
): { size: number; lines: string[] } {
  const { width: measureAt } = fontMetrics(options.font);
  const sizes = [...options.sizes].sort((a, b) => b - a);
  for (const size of sizes) {
    const { lines, split } = wrap(text, options.width, (s) => measureAt(s, size));
    if (!split && lines.length <= options.maxLines) return { size, lines };
  }
  // Rien ne tient : la plus petite taille, avec autant de lignes qu'il faut.
  const size = sizes[sizes.length - 1];
  return { size, lines: wrap(text, options.width, (s) => measureAt(s, size)).lines };
}

// ---------------------------------------------------------------- chiffres mis en avant

/**
 * Mot d'une légende. `number` : chiffre mis en avant ; `glue` : collé au précédent, sans espace ;
 * `bind` : séparé du précédent par une espace insécable (même ligne, avec une espace).
 */
export type Piece = { text: string; number: boolean; glue: boolean; bind: boolean };

// Un nombre (milliers séparés par une espace fine ou insécable), suivi ou non de « % » (espace ou non). Pas une saison
// (« 2001-02 », « 2010/11 ») ni un nombre collé à une lettre.
const NUMBER = /(?<![\p{L}\d\-/])(?:\d{1,3}(?:[\u00a0\u202f]\d{3})+|\d+)(?:[ \u00a0\u202f]?%)?(?![\p{L}\d\-/])/gu;
const NBSP = /[\u00a0\u202f]/;

/** Découpe une phrase en mots ; les nombres sont à part, sauf dans les passages `keep` (nom d'un maillot). */
export function numberPieces(raw: string, keep: readonly string[] = []): Piece[] {
  // Nos polices n'ont pas l'espace fine (séparateur de milliers en français) : remplacée par l'insécable.
  const text = raw.replace(/\u202f/g, "\u00a0");
  const kept: [number, number][] = [];
  for (const k of keep) {
    if (!k) continue;
    for (let i = text.indexOf(k); i >= 0; i = text.indexOf(k, i + k.length)) kept.push([i, i + k.length]);
  }
  const pieces: Piece[] = [];
  // Ce qui sépare le prochain mot du précédent : rien, une espace, une espace insécable.
  let joint: "glue" | "space" | "bind" = "space";
  const push = (text: string, number: boolean) => {
    pieces.push({ text, number, glue: pieces.length > 0 && joint === "glue", bind: pieces.length > 0 && joint === "bind" });
    joint = "glue";
  };
  const plain = (segment: string) => {
    for (const ch of segment.split(/([ \u00a0\u202f])/)) {
      if (ch === " ") joint = "space";
      else if (NBSP.test(ch) && ch.length === 1) joint = joint === "space" ? "space" : "bind";
      else if (ch) push(ch, false);
    }
  };
  let last = 0;
  for (const m of text.matchAll(NUMBER)) {
    const start = m.index;
    if (kept.some(([a, b]) => start >= a && start < b)) continue;
    plain(text.slice(last, start));
    push(m[0], true);
    last = start + m[0].length;
  }
  plain(text.slice(last));
  return pieces;
}

/** Taille et lignes d'une légende aux chiffres mis en avant. Un mot ou un chiffre n'est jamais coupé. */
export function fitPieces(
  pieces: readonly Piece[],
  options: { width: number; sizes: readonly number[]; maxLines: number; numberScale: number }
): { size: number; lines: Piece[][] } {
  const bold = fontMetrics("archivoBold");
  const num = fontMetrics("archivoNumber");
  // Un mot et ce qui lui est collé forment un bloc insécable.
  const units: Piece[][] = [];
  for (const p of pieces) {
    if ((p.glue || p.bind) && units.length) units[units.length - 1].push(p);
    else units.push([p]);
  }
  const layout = (size: number) => {
    const space = bold.width(" ", size);
    const width = (u: Piece[]) =>
      u.reduce(
        (w, p) => w + (p.bind ? space : 0) + (p.number ? num.width(p.text, Math.round(size * options.numberScale)) : bold.width(p.text, size)),
        0
      );
    const lines: Piece[][] = [];
    let used = 0;
    for (const u of units) {
      const w = width(u);
      if (lines.length && used + space + w <= options.width) {
        lines[lines.length - 1].push(...u);
        used += space + w;
      } else {
        lines.push([...u]);
        used = w;
      }
    }
    return lines;
  };
  const sizes = [...options.sizes].sort((a, b) => b - a);
  for (const size of sizes) {
    const lines = layout(size);
    if (lines.length <= options.maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: layout(size) };
}
