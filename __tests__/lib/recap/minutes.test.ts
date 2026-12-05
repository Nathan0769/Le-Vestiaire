import { describe, it, expect } from "vitest";
import { screenMinutes } from "@/lib/recap/minutes";

const label = (n: number) => screenMinutes(n).map((m) => (m.added ? `${m.minute}'+${m.added}` : `${m.minute}'`));

describe("screenMinutes", () => {
  it("10 écrans : 1' à l'intro, 90' à la fin, 45'+2 au plus près de la mi-temps", () => {
    expect(label(10)).toEqual(["1'", "11'", "21'", "31'", "45'+2", "50'", "60'", "70'", "80'", "90'"]);
  });

  it("7 écrans (« Ton vestiaire »)", () => {
    expect(label(7)).toEqual(["1'", "16'", "31'", "45'+2", "60'", "75'", "90'"]);
  });

  it("3 écrans : l'écran du milieu est à la mi-temps", () => {
    expect(label(3)).toEqual(["1'", "45'+2", "90'"]);
  });

  it("2 écrans : pas de mi-temps", () => {
    expect(label(2)).toEqual(["1'", "90'"]);
  });

  it("1 écran : 90'", () => {
    expect(label(1)).toEqual(["90'"]);
  });

  it("8 écrans : la minute la plus proche de 45' devient 45'+2", () => {
    // 8 écrans : 39' et 52' sont à 6 et 7 minutes de 45'.
    expect(label(8)).toEqual(["1'", "14'", "26'", "45'+2", "52'", "65'", "77'", "90'"]);
  });
});
