import { describe, it, expect } from "vitest";
import { unprefixedDefaultLocalePath } from "@/lib/default-locale-redirect";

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
