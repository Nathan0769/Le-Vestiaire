// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import { GOLD, WINE, rowColors, screenZones, type Box, type ScreenImageProps } from "@/lib/recap/images/screen-image";
import { PROFILE_KEYS } from "@/lib/recap/schema";
import type { RecapResponse, RecapScreen } from "@/types/recap";

const LOCALES = ["fr", "en", "es", "de", "pt", "nl", "it"];
const FIXTURES = ["recap", "recap.locker", "recap.reduced"];

const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function props(locale: string, fixture: string, screen: RecapScreen): ScreenImageProps {
  const messages = JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
  const translate = createTranslator({ locale, messages });
  const recap = (JSON.parse(readFileSync(`contracts/fixtures/${fixture}.json`, "utf8")) as RecapResponse).recap!;
  return {
    screen: screen as ScreenImageProps["screen"],
    kind: recap.kind,
    single: recap.screens.some((s) => s.type === "final" && s.single !== null),
    images: {},
    minute: { minute: 45, added: 2 },
    username: "un_pseudo_assez_long_2026",
    locale,
    t: (key, values) => translate(key as never, values as never),
  };
}

/** Tous les écrans à vérifier : les exemples, chaque profil et des noms très longs. */
function cases(): [string, ScreenImageProps][] {
  const out: [string, ScreenImageProps][] = [];
  for (const locale of LOCALES) {
    for (const fixture of FIXTURES) {
      const recap = (JSON.parse(readFileSync(`contracts/fixtures/${fixture}.json`, "utf8")) as RecapResponse).recap!;
      for (const screen of recap.screens) {
        if (screen.type === "final") continue;
        out.push([`${locale} ${fixture} ${screen.type}`, props(locale, fixture, screen)]);
        if (screen.type === "profile") {
          for (const key of PROFILE_KEYS) out.push([`${locale} profil ${key}`, props(locale, fixture, { ...screen, key })]);
        }
        if (screen.type === "club") {
          const long = { ...screen, name: "Borussia Mönchengladbach Frauen U19 Team", sharePercent: 100 };
          out.push([`${locale} ${fixture} club long`, props(locale, fixture, long)]);
        }
      }
    }
  }
  return out;
}

describe("zones des images", () => {
  it.each(cases())("aucun maillot ne couvre un texte clé : %s", (_, p) => {
    const { keys, shirts } = screenZones(p);
    for (const key of keys) for (const shirt of shirts) expect({ key, shirt, overlap: overlap(key, shirt) }).toMatchObject({ overlap: false });
  });

  it("vérifie bien les écrans à maillots et textes clés", () => {
    const screens = cases().map(([, p]) => ({ type: p.screen.type, zones: screenZones(p) }));
    for (const type of ["intro", "count", "club", "era", "profile", "wish"]) {
      expect(screens.some((s) => s.type === type && s.zones.keys.length > 0 && s.zones.shirts.length > 0)).toBe(true);
    }
  });
});

describe("rowColors", () => {
  it("garde une rangée en or quand il n'en reste qu'une", () => {
    expect(rowColors([WINE, GOLD, WINE], 1)).toEqual([GOLD]);
  });

  it("garde l'ordre prévu quand l'or est visible", () => {
    expect(rowColors([WINE, GOLD, WINE], 3)).toEqual([WINE, GOLD, WINE]);
    expect(rowColors([WINE, GOLD, WINE], 2)).toEqual([WINE, GOLD]);
  });
});
