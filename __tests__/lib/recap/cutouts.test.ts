import { describe, it, expect, vi } from "vitest";
import { cutoutUrl, loadCutoutIds, parseCutoutManifest } from "@/lib/recap/cutouts";

const BASE = "https://static.test.r2.dev";
const manifest = (body: unknown, ok = true) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status: ok ? 200 : 404 }));

describe("parseCutoutManifest", () => {
  it("lit la liste des maillots détourés", () => {
    expect([...parseCutoutManifest({ jerseyIds: ["a1", "b-2"] })]).toEqual(["a1", "b-2"]);
  });

  it.each([null, {}, { jerseyIds: "a1" }, { jerseyIds: ["../x"] }, { jerseyIds: [""] }])(
    "rend une liste vide pour %j : le récap affiche les cadres blancs",
    (body) => {
      expect(parseCutoutManifest(body).size).toBe(0);
    }
  );
});

describe("cutoutUrl", () => {
  it("pointe vers le WebP du maillot", () => {
    expect(cutoutUrl(BASE, "a1")).toBe(`${BASE}/recap/2026/cutouts/a1.webp`);
  });
});

describe("loadCutoutIds", () => {
  it("charge la liste publiée", async () => {
    const fetcher = manifest({ jerseyIds: ["a1"] });
    const ids = await loadCutoutIds(BASE, fetcher);
    expect([...ids]).toEqual(["a1"]);
    expect(fetcher).toHaveBeenCalledWith(`${BASE}/recap/2026/cutouts/manifest.json`, expect.anything());
  });

  it("rend une liste vide si la liste n'existe pas encore", async () => {
    expect((await loadCutoutIds(BASE, manifest({}, false))).size).toBe(0);
  });

  it("rend une liste vide si R2 ne répond pas", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("réseau");
    });
    expect((await loadCutoutIds(BASE, fetcher)).size).toBe(0);
  });

  it("ne lit rien sans adresse https", async () => {
    const fetcher = manifest({ jerseyIds: ["a1"] });
    expect((await loadCutoutIds(undefined, fetcher)).size).toBe(0);
    expect((await loadCutoutIds("http://static.test", fetcher)).size).toBe(0);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
