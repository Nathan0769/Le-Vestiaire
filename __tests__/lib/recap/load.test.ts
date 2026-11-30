import { describe, it, expect } from "vitest";
import { chunk, safeImageUrl } from "@/lib/recap/load-helpers";
import { recapJerseySchema } from "@/lib/recap/schema";
import { makeJersey } from "@/__tests__/helpers/recap-factories";

describe("safeImageUrl", () => {
  it("garde une adresse https", () => {
    expect(safeImageUrl("https://test.r2.dev/a.webp")).toBe("https://test.r2.dev/a.webp");
  });

  it.each(["", "/images/a.png", "javascript:alert(1)", "http://test.r2.dev/a.webp"])(
    "remplace %j par une image valide",
    (url) => {
      const imageUrl = safeImageUrl(url);
      expect(imageUrl).toMatch(/^https:\/\//);
      expect(recapJerseySchema.safeParse(makeJersey({ imageUrl })).success).toBe(true);
    }
  );
});

describe("chunk", () => {
  it("découpe en lots sans perdre d'élément", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("ne crée pas de lot vide", () => {
    expect(chunk([], 50)).toEqual([]);
  });
});
