import { describe, it, expect } from "vitest";
import {
  AUTH_GATE_INTENTS,
  isValidReturnTo,
  buildReturnTo,
  buildAuthUrl,
  parsePendingIntent,
  withRef,
  buildSignupCardReturnTo,
  internalReturnPath,
} from "@/lib/auth-gate";

describe("isValidReturnTo", () => {
  it("accepts internal absolute paths", () => {
    expect(isValidReturnTo("/fr/jerseys/123")).toBe(true);
    expect(isValidReturnTo("/")).toBe(true);
  });

  it("rejects null and empty", () => {
    expect(isValidReturnTo(null)).toBe(false);
    expect(isValidReturnTo("")).toBe(false);
    expect(isValidReturnTo(undefined)).toBe(false);
  });

  it("rejects protocol-relative URLs", () => {
    expect(isValidReturnTo("//evil.com")).toBe(false);
  });

  it("rejects absolute URLs with protocol", () => {
    expect(isValidReturnTo("http://evil.com")).toBe(false);
    expect(isValidReturnTo("https://evil.com")).toBe(false);
    expect(isValidReturnTo("javascript:alert(1)")).toBe(false);
  });

  it("rejects relative paths without leading slash", () => {
    expect(isValidReturnTo("jerseys/123")).toBe(false);
  });

  // Les navigateurs lisent "/\\evil.com" comme "//evil.com" et suppriment
  // tabulations et retours à la ligne : redirection ouverte sinon.
  it("rejects backslash and control characters", () => {
    expect(isValidReturnTo("/\\evil.com")).toBe(false);
    expect(isValidReturnTo("/\t/evil.com")).toBe(false);
    expect(isValidReturnTo("/\n/evil.com")).toBe(false);
  });
});

describe("internalReturnPath", () => {
  it("keeps a path without locale", () => {
    expect(internalReturnPath("/jerseys/abc?intent=add_collection")).toBe(
      "/jerseys/abc?intent=add_collection"
    );
  });

  it("strips the locale of an old prefixed returnTo", () => {
    expect(internalReturnPath("/en/jerseys/abc?intent=report")).toBe("/jerseys/abc?intent=report");
    expect(internalReturnPath("/fr/collection")).toBe("/collection");
    expect(internalReturnPath("/en")).toBe("/");
    expect(internalReturnPath("/en?ref=recap")).toBe("/?ref=recap");
  });

  it("does not mistake a path starting like a locale for a prefix", () => {
    expect(internalReturnPath("/entree")).toBe("/entree");
  });

  it("rejects external targets, before and after stripping the locale", () => {
    expect(internalReturnPath("//evil.com")).toBeNull();
    expect(internalReturnPath("https://evil.com")).toBeNull();
    expect(internalReturnPath("/en//evil.com")).toBeNull();
    expect(internalReturnPath("/en/\\evil.com")).toBeNull();
    expect(internalReturnPath(undefined)).toBeNull();
  });
});

describe("buildReturnTo", () => {
  it("appends intent as query param on path without existing query", () => {
    expect(buildReturnTo("/fr/jerseys/abc", "add_collection")).toBe(
      "/fr/jerseys/abc?intent=add_collection"
    );
  });

  it("appends intent to path with existing query params", () => {
    expect(buildReturnTo("/fr/jerseys/abc?page=2", "add_wishlist")).toBe(
      "/fr/jerseys/abc?page=2&intent=add_wishlist"
    );
  });

  it("replaces an existing intent param", () => {
    expect(buildReturnTo("/fr/jerseys/abc?intent=report", "add_collection")).toBe(
      "/fr/jerseys/abc?intent=add_collection"
    );
  });
});

describe("buildAuthUrl", () => {
  it("encodes returnTo in query param", () => {
    const url = buildAuthUrl("signUp", "/fr/jerseys/abc?intent=add_collection");
    expect(url).toBe(
      "/auth/signUp?returnTo=%2Ffr%2Fjerseys%2Fabc%3Fintent%3Dadd_collection"
    );
  });

  it("builds login URL", () => {
    expect(buildAuthUrl("login", "/fr/x")).toBe("/auth/login?returnTo=%2Ffr%2Fx");
  });
});

describe("parsePendingIntent", () => {
  it("returns valid intent from search params", () => {
    const params = new URLSearchParams("?intent=add_collection");
    expect(parsePendingIntent(params)).toBe("add_collection");
  });

  it("returns null for unknown intent", () => {
    const params = new URLSearchParams("?intent=foobar");
    expect(parsePendingIntent(params)).toBeNull();
  });

  it("returns null when intent missing", () => {
    expect(parsePendingIntent(new URLSearchParams(""))).toBeNull();
  });

  it("returns add_wishlist and report intents", () => {
    expect(parsePendingIntent(new URLSearchParams("?intent=add_wishlist"))).toBe("add_wishlist");
    expect(parsePendingIntent(new URLSearchParams("?intent=report"))).toBe("report");
  });
});

describe("AUTH_GATE_INTENTS", () => {
  it("exposes the 3 supported intents", () => {
    expect(AUTH_GATE_INTENTS).toEqual(["add_collection", "add_wishlist", "report"]);
  });
});

describe("withRef", () => {
  it("reporte le ?ref= de la page courante dans returnTo", () => {
    expect(withRef("/fr/w/abc?intent=add_wishlist", "?ref=recap&x=1")).toBe(
      "/fr/w/abc?intent=add_wishlist&ref=recap"
    );
    expect(withRef("/u/nathan", "?ref=parrain")).toBe("/u/nathan?ref=parrain");
  });

  it("ne change rien sans ref, avec un ref invalide, ou si returnTo en a déjà un", () => {
    expect(withRef("/jerseys", "")).toBe("/jerseys");
    expect(withRef("/jerseys", "?ref=<x>")).toBe("/jerseys");
    expect(withRef("/jerseys?ref=a", "?ref=b")).toBe("/jerseys?ref=a");
  });
});

describe("buildSignupCardReturnTo", () => {
  it("marque l'encart de la fiche avec ref=fiche-encart et garde l'intention", () => {
    expect(
      buildSignupCardReturnTo("/jerseys/l1/clubs/psg/jerseys/maillot-psg", "add_wishlist", "")
    ).toBe("/jerseys/l1/clubs/psg/jerseys/maillot-psg?intent=add_wishlist&ref=fiche-encart");
  });

  it("laisse la priorité au ?ref= d'arrivée (parrainage, wishlist partagée)", () => {
    expect(buildSignupCardReturnTo("/jerseys/x", "add_collection", "?ref=parrain")).toBe(
      "/jerseys/x?intent=add_collection&ref=parrain"
    );
  });
});
