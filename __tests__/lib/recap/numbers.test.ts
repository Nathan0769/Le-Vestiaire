import { describe, expect, it } from "vitest";
import { captionParts } from "@/lib/recap/numbers";

const gold = (text: string, keep?: string[]) => captionParts(text, keep).filter((p) => p.number).map((p) => p.text);

describe("captionParts", () => {
  it("isole les nombres, avec leur %, sans perdre un caractère", () => {
    const text = "24 nouveaux maillots. Dans le top 11 % des collectionneurs.";
    expect(gold(text)).toEqual(["24", "11 %"]);
    expect(captionParts(text).map((p) => p.text).join("")).toBe(text);
  });

  it("laisse les saisons et les nombres collés à une lettre dans le texte", () => {
    expect(gold("Lyon Extérieur 2001-02, 2010/11, U21")).toEqual([]);
  });

  it("laisse le nom du maillot dans le texte", () => {
    expect(gold("Schalke 04 Domicile 2010. 3 maillots.", ["Schalke 04 Domicile 2010"])).toEqual(["3"]);
  });

  it("texte sans nombre, texte vide", () => {
    expect(captionParts("Bien vu.")).toEqual([{ text: "Bien vu.", number: false }]);
    expect(captionParts("")).toEqual([]);
  });
});
