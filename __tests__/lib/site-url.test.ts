import { describe, it, expect } from "vitest";
import {
  SITE_URL,
  languageAlternates,
  localizedPath,
  pageAlternates,
  localizedUrl,
} from "@/lib/site-url";

describe("localizedPath", () => {
  it("n'ajoute pas de préfixe en français, préfixe les autres langues", () => {
    expect([
      localizedPath("fr", "/jerseys"),
      localizedPath("en", "/jerseys"),
      localizedPath("de", "/u/nathan/collection"),
    ]).toEqual(["/jerseys", "/en/jerseys", "/de/u/nathan/collection"]);
  });

  it("donne / pour l'accueil français et /en sans barre finale pour l'anglais", () => {
    expect([
      localizedPath("fr", "/"),
      localizedPath("fr", ""),
      localizedPath("en", "/"),
      localizedPath("en", ""),
    ]).toEqual(["/", "/", "/en", "/en"]);
  });

  it("traite une langue inconnue comme le français", () => {
    expect(localizedPath("xx", "/jerseys")).toBe("/jerseys");
  });
});

describe("localizedUrl", () => {
  it("donne l'adresse absolue, sans barre finale pour l'accueil français", () => {
    expect([
      localizedUrl("fr", "/"),
      localizedUrl("fr", "/jerseys/ligue-1"),
      localizedUrl("it", "/jerseys/ligue-1"),
    ]).toEqual([
      SITE_URL,
      `${SITE_URL}/jerseys/ligue-1`,
      `${SITE_URL}/it/jerseys/ligue-1`,
    ]);
  });
});

describe("languageAlternates", () => {
  it("liste les 7 langues et x-default vers la version française sans préfixe", () => {
    expect(languageAlternates("/jerseys")).toEqual({
      fr: `${SITE_URL}/jerseys`,
      en: `${SITE_URL}/en/jerseys`,
      es: `${SITE_URL}/es/jerseys`,
      de: `${SITE_URL}/de/jerseys`,
      pt: `${SITE_URL}/pt/jerseys`,
      nl: `${SITE_URL}/nl/jerseys`,
      it: `${SITE_URL}/it/jerseys`,
      "x-default": `${SITE_URL}/jerseys`,
    });
  });
});

describe("pageAlternates", () => {
  it("donne le canonical de la langue affichée et les hreflang de la page", () => {
    expect(pageAlternates("en", "/leaderboard")).toEqual({
      canonical: `${SITE_URL}/en/leaderboard`,
      languages: languageAlternates("/leaderboard"),
    });
  });
});
