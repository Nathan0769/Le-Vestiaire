import localFont from "next/font/local";

// Mêmes fichiers que les images de partage (licences OFL dans assets/fonts/).
const anton = localFont({ src: "../../assets/fonts/Anton-Regular.ttf", variable: "--font-recap-title", display: "swap" });
const archivo = localFont({
  src: [
    { path: "../../assets/fonts/Archivo-Medium.ttf", weight: "500" },
    { path: "../../assets/fonts/Archivo-Bold.ttf", weight: "700" },
  ],
  variable: "--font-recap-text",
  display: "swap",
});
const archivoNumber = localFont({
  src: "../../assets/fonts/Archivo-CondensedExtraBoldItalic.ttf",
  variable: "--font-recap-number",
  display: "swap",
});

/** À poser sur le conteneur du récap. */
export const recapFonts = `${anton.variable} ${archivo.variable} ${archivoNumber.variable} font-[family-name:var(--font-recap-text)] font-medium`;

export const TITLE_FONT = "font-[family-name:var(--font-recap-title)] font-normal uppercase";
export const NUMBER_FONT = "font-[family-name:var(--font-recap-number)] font-normal text-[1.1em] leading-none";
