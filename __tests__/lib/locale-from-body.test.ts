import { describe, it, expect } from "vitest";
import { localeFromBody } from "@/lib/request-locale";

describe("localeFromBody", () => {
  it("garde une langue supportée envoyée par la page", () => {
    expect(localeFromBody({ locale: "en" })).toBe("en");
    expect(localeFromBody({ locale: "pt" })).toBe("pt");
  });

  it("revient au français pour une langue inconnue, un type inattendu ou un corps absent", () => {
    expect(localeFromBody({ locale: "xx" })).toBe("fr");
    expect(localeFromBody({ locale: "/evil" })).toBe("fr");
    expect(localeFromBody({ locale: 42 })).toBe("fr");
    expect(localeFromBody({})).toBe("fr");
    expect(localeFromBody(null)).toBe("fr");
    expect(localeFromBody("en")).toBe("fr");
  });
});
