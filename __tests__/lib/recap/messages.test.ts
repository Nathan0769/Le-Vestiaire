import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PROFILE_KEYS } from "@/lib/recap/schema";

const LOCALES = ["fr", "en", "es", "de", "pt", "nl", "it"] as const;
type Tree = { [key: string]: string | Tree };

const recap = (locale: string) =>
  (JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as { Recap?: Tree }).Recap ?? {};

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(tree).flatMap(([key, value]) =>
      typeof value === "string" ? [[prefix + key, value]] : Object.entries(flatten(value, `${prefix}${key}.`))
    )
  );
}

/** Variables d'un message ICU : `{nom}` et `{nom, plural, ...}`. */
const variables = (message: string) => [...new Set([...message.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((m) => m[1]))].sort();

const balanced = (message: string) =>
  [...message].reduce((depth, c) => (depth < 0 ? depth : depth + (c === "{" ? 1 : c === "}" ? -1 : 0)), 0) === 0;

const fr = flatten(recap("fr"));

describe("textes du récap", () => {
  it("existent en français, dont les 16 profils", () => {
    expect(Object.keys(fr).length).toBeGreaterThan(40);
    for (const key of PROFILE_KEYS) {
      for (const field of ["intro", "name", "title", "phrase"]) expect(fr[`profiles.${key}.${field}`]).toBeTruthy();
    }
  });

  it("nomment le poste de chacun des 16 profils (tableau tactique)", () => {
    for (const key of PROFILE_KEYS) expect(fr[`match.positions.${key}`], key).toBeTruthy();
  });

  it.each(LOCALES)("ont les mêmes clés et les mêmes variables en %s", (locale) => {
    const messages = flatten(recap(locale));
    expect(Object.keys(messages).sort()).toEqual(Object.keys(fr).sort());
    for (const [key, message] of Object.entries(messages)) {
      expect({ key, vars: variables(message) }).toEqual({ key, vars: variables(fr[key]) });
      expect({ key, balanced: balanced(message) }).toEqual({ key, balanced: true });
    }
  });

  it("mettent une espace insécable avant ? ! : % en français", () => {
    for (const [key, message] of Object.entries(fr)) {
      expect({ key, message }).not.toEqual({ key, message: expect.stringMatching(/ [?!:%]|[^\s {][?!:%]/) });
    }
  });
});
