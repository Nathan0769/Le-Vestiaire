import { ImageResponse } from "next/og";
import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { loadOgFonts } from "@/lib/og/fonts";
import { fetchImageAsDataUri } from "@/lib/og/image-data-uri";
import { homeQrDataUri } from "@/lib/og/qr";
import { SITE_URL } from "@/lib/site-entity";
import type { RecapData, RecapScreen } from "@/types/recap";
import { screenMinutes, type ScreenMinute } from "../minutes";
import { FinalImage } from "./final-image";
import { IMAGE_HEIGHT, IMAGE_WIDTH, ScreenImage, type RecapImage } from "./screen-image";

const MAX_IMAGE_PX = 800;

export type ImageSettings = { showUsername: boolean; showPlayer: boolean };

type Jersey = { jerseyId: string; imageUrl: string; cutoutUrl: string | null };

export function jerseysOf(screen: RecapScreen): Jersey[] {
  switch (screen.type) {
    case "intro":
    case "wish":
      return [screen.jersey];
    case "count":
    case "club":
    case "profile":
      return screen.jerseys;
    case "era":
      return [screen.oldest.jersey, screen.newest.jersey];
    case "gem":
      return [screen.jersey];
    case "final":
      return screen.single ? [screen.single.jersey] : screen.gems;
    default:
      return [];
  }
}

/**
 * Détourages seulement : jamais la photo du catalogue dans un cadre blanc (choix de Nathan,
 * 02/12/2026). Ces adresses viennent du récap figé, jamais du client. Une image illisible est absente.
 */
export async function loadImages(jerseys: Jersey[]): Promise<Record<string, RecapImage>> {
  const entries = await Promise.all(
    [...new Map(jerseys.map((j) => [j.jerseyId, j])).values()].map(async (j) => {
      if (!j.cutoutUrl) return null;
      const src = await fetchImageAsDataUri(j.cutoutUrl, { maxPx: MAX_IMAGE_PX, label: "recap-image" });
      return src ? ([j.jerseyId, { src }] as const) : null;
    })
  );
  return Object.fromEntries(entries.filter((e) => e !== null));
}

/** Listes de maillots réduites à ceux qui ont une image : les places restent aux maillots montrés. */
export function shownJerseys<S extends RecapScreen>(screen: S, images: Record<string, RecapImage>): S {
  if (screen.type !== "count" && screen.type !== "club" && screen.type !== "profile") return screen;
  return { ...screen, jerseys: screen.jerseys.filter((j) => images[j.jerseyId]) };
}

/** Minute du chrono : place de l'écran parmi ceux que montrent les réglages (spec §17). */
export function screenMinute(screens: readonly RecapScreen[], screen: RecapScreen, settings: ImageSettings): ScreenMinute {
  const shown = screens.filter((s) => s.type !== "player" || settings.showPlayer);
  const index = Math.max(0, shown.findIndex((s) => s.type === screen.type));
  return screenMinutes(shown.length)[index];
}

/** Écran demandé, ou null s'il est absent ou masqué par les réglages. */
export function pickScreen(data: RecapData, type: RecapScreen["type"], settings: ImageSettings): RecapScreen | null {
  if (type === "player" && !settings.showPlayer) return null;
  const screen = data.screens.find((s) => s.type === type);
  return screen ?? null;
}

export async function renderRecapImage(input: {
  data: RecapData;
  screen: RecapScreen;
  settings: ImageSettings;
  username: string;
  locale: Locale;
  headers: Record<string, string>;
}): Promise<ImageResponse> {
  const { data, screen, settings, locale } = input;
  const messages = (await import(`@/messages/${locale}.json`)).default;
  const translate = createTranslator({ locale, messages });
  const t = (key: string, values?: Record<string, string | number>) => translate(key as never, values as never);
  const images = await loadImages(jerseysOf(screen));
  const single = data.screens.some((s) => s.type === "final" && s.single !== null);

  const element =
    screen.type === "final" ? (
      <FinalImage
        screen={screen}
        kind={data.kind}
        // Données masquées retirées avant le composant.
        username={settings.showUsername ? input.username : null}
        showPlayer={settings.showPlayer}
        images={images}
        qrDataUri={await homeQrDataUri(SITE_URL)}
        t={t}
        locale={locale}
      />
    ) : (
      <ScreenImage
        // Un seul maillot : gardé pour sa légende, sa photo absente s'il n'est pas détouré.
        screen={single ? screen : shownJerseys(screen, images)}
        kind={data.kind}
        single={single}
        images={images}
        minute={screenMinute(data.screens, screen, settings)}
        username={settings.showUsername ? input.username : null}
        t={t}
        locale={locale}
      />
    );
  return new ImageResponse(element, {
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    fonts: await loadOgFonts(),
    headers: input.headers,
  });
}
