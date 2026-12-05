import { readFile } from "node:fs/promises";
import path from "node:path";

// Polices des images du récap (next/og) : TTF statiques, Satori ne lit pas les polices variables.
// Licences OFL dans assets/fonts/. Le dossier est inclus dans les fonctions Vercel par
// outputFileTracingIncludes (next.config.ts).

const FONTS_DIR = path.join(process.cwd(), "assets/fonts");

const FILES = [
  { name: "Anton", weight: 400, file: "Anton-Regular.ttf" },
  { name: "Archivo", weight: 500, file: "Archivo-Medium.ttf" },
  { name: "Archivo", weight: 700, file: "Archivo-Bold.ttf" },
  // Chiffres des phrases du récap : Archivo graisse 800, largeur 62, italique (instance statique).
  { name: "ArchivoNumber", weight: 400, file: "Archivo-CondensedExtraBoldItalic.ttf" },
] as const;

export type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 700;
  style: "normal";
};

let cache: Promise<OgFont[]> | null = null;

export function loadOgFonts(): Promise<OgFont[]> {
  cache ??= Promise.all(
    FILES.map(async ({ name, weight, file }) => {
      const buffer = await readFile(path.join(FONTS_DIR, file));
      const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
      return { name, data, weight, style: "normal" as const };
    })
  ).catch((error) => {
    // Un échec ne doit pas rester en mémoire : la prochaine image réessaie.
    cache = null;
    throw error;
  });
  return cache;
}
