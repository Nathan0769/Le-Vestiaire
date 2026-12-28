import { describe, it, expect } from "vitest";
import { cookieLocalePath, localeCookieToSet, unprefixedDefaultLocalePath } from "@/lib/default-locale-redirect";

describe("unprefixedDefaultLocalePath", () => {
  it("retire le préfixe /fr et garde la query string", () => {
    expect([
      unprefixedDefaultLocalePath("/fr", ""),
      unprefixedDefaultLocalePath("/fr/", ""),
      unprefixedDefaultLocalePath("/fr/jerseys", ""),
      unprefixedDefaultLocalePath("/fr/bilan/2026/AbCdEf123456", "?ref=mail&x=1"),
      unprefixedDefaultLocalePath("/fr", "?utm=x"),
    ]).toEqual(["/", "/", "/jerseys", "/bilan/2026/AbCdEf123456?ref=mail&x=1", "/?utm=x"]);
  });

  it("ne touche ni les autres langues ni un chemin qui commence seulement par fr", () => {
    expect([
      unprefixedDefaultLocalePath("/", ""),
      unprefixedDefaultLocalePath("/jerseys", ""),
      unprefixedDefaultLocalePath("/en/jerseys", ""),
      unprefixedDefaultLocalePath("/france", ""),
      unprefixedDefaultLocalePath("/fransk/fr", ""),
    ]).toEqual([null, null, null, null, null]);
  });
});

describe("cookieLocalePath", () => {
  it("renvoie vers la langue du cookie une adresse sans préfixe, query gardée", () => {
    expect([
      cookieLocalePath("/jerseys", "?page=2", "en"),
      cookieLocalePath("/", "", "de"),
      cookieLocalePath("/", "?utm=x", "it"),
    ]).toEqual(["/en/jerseys?page=2", "/de", "/it?utm=x"]);
  });

  it("affiche le français sans cookie, avec fr ou une valeur inconnue", () => {
    expect([
      cookieLocalePath("/jerseys", "", undefined),
      cookieLocalePath("/jerseys", "", "fr"),
      cookieLocalePath("/jerseys", "", "xx"),
    ]).toEqual([null, null, null]);
  });

  it("ne touche pas une adresse déjà préfixée", () => {
    expect([
      cookieLocalePath("/en/jerseys", "", "de"),
      cookieLocalePath("/de", "", "en"),
    ]).toEqual([null, null]);
  });
});

describe("localeCookieToSet", () => {
  it("donne la langue d'une page préfixée quand le cookie est absent ou différent", () => {
    expect([
      localeCookieToSet("/en/jerseys", undefined),
      localeCookieToSet("/de", "en"),
      localeCookieToSet("/en/jerseys", "en"),
    ]).toEqual(["en", "de", null]);
  });

  it("ne pose rien sur une page française sans préfixe", () => {
    expect([localeCookieToSet("/jerseys", undefined), localeCookieToSet("/", "fr")]).toEqual([null, null]);
  });
});
