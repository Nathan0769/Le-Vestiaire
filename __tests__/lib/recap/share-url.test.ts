import { describe, it, expect } from "vitest";
import { recapShareUrl } from "@/lib/recap/response";

describe("recapShareUrl", () => {
  it("donne le lien sans /fr en français, préfixé dans les autres langues", () => {
    expect([recapShareUrl("AbCdEf123456", "fr"), recapShareUrl("AbCdEf123456", "en")]).toEqual([
      "https://le-vestiaire-foot.fr/bilan/2026/AbCdEf123456",
      "https://le-vestiaire-foot.fr/en/bilan/2026/AbCdEf123456",
    ]);
  });
});
