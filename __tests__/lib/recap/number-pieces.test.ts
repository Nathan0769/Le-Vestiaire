// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fitPieces, numberPieces } from "@/lib/recap/text-size";

const NB = " ";
const nums = (text: string, keep?: string[]) => numberPieces(text, keep).filter((p) => p.number).map((p) => p.text);

describe("numberPieces", () => {
  it("garde « 11 % » d'un seul tenant, en chiffre", () => {
    expect(nums(`Dans le top 11${NB}% des collectionneurs.`)).toEqual([`11${NB}%`]);
    expect(nums("No top 11 % dos colecionadores.")).toEqual(["11 %"]);
  });

  it("met chaque nombre en avant, quelle que soit la langue (« 1 sur 11 », « 1 in 11 »)", () => {
    expect(nums("1 sur 11 comme toi.")).toEqual(["1", "11"]);
    expect(nums("1 in 11 like you.")).toEqual(["1", "11"]);
  });

  it("laisse les saisons dans le texte", () => {
    expect(nums("Lyon Domicile 2001-02, en tête de ta wishlist.")).toEqual([]);
    expect(nums("Saison 2010/11")).toEqual([]);
  });

  it("laisse dans le texte les passages demandés (nom du maillot)", () => {
    expect(nums("Brésil Domicile 1998. La pièce la plus cotée.", ["Brésil Domicile 1998"])).toEqual([]);
    expect(nums("Brésil Domicile 1998, 3 fois.", ["Brésil Domicile 1998"])).toEqual(["3"]);
  });

  it("lie les mots séparés par une espace insécable (« 1 sur 13 »), sans les coller", () => {
    const pieces = numberPieces(`1${NB}sur${NB}13 comme toi.`);
    expect(pieces.slice(0, 3)).toEqual([
      { text: "1", number: true, glue: false, bind: false },
      { text: "sur", number: false, glue: false, bind: true },
      { text: "13", number: true, glue: false, bind: true },
    ]);
  });

  it("garde un nombre à séparateur de milliers d'un seul tenant, espace fine remplacée (absente des polices)", () => {
    expect(nums("1\u202f234 maillots")).toEqual([`1${NB}234`]);
    expect(nums(`1${NB}234 maillots`)).toEqual([`1${NB}234`]);
  });

  it("garde la ponctuation collée au mot, et reconstitue la phrase", () => {
    const text = `16 nouveaux maillots. Dans le top 19${NB}% des collectionneurs.`;
    const pieces = numberPieces(text);
    expect(pieces.map((p) => p.text).join(" ").replace(/ ([.,])/g, "$1")).toBe(text);
    expect(pieces.find((p) => p.text.startsWith("19"))?.text).toBe(`19${NB}%`);
  });
});

describe("fitPieces", () => {
  const options = { width: 920, sizes: [56, 50, 44], maxLines: 3, numberScale: 1.1 };

  it("prend la plus grande taille quand la phrase tient", () => {
    const { size, lines } = fitPieces(numberPieces("16 nouveaux maillots."), options);
    expect(size).toBe(56);
    expect(lines).toHaveLength(1);
  });

  it("réduit la taille avant de dépasser le nombre de lignes", () => {
    const long = "Un très long texte avec 12 maillots et encore des mots ".repeat(2).trim();
    const { size, lines } = fitPieces(numberPieces(long), options);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(size).toBeLessThan(56);
  });

  it("ne sépare jamais « 1 sur 13 » entre deux lignes", () => {
    const text = `Renard des surfaces, et franchement assez rare, 1${NB}sur${NB}13 comme toi.`;
    for (const width of [300, 420, 560, 700]) {
      const { lines } = fitPieces(numberPieces(text), { ...options, width, maxLines: 9 });
      const line = lines.find((l) => l.some((p) => p.text === "sur"))!;
      expect(line.map((p) => p.text)).toEqual(expect.arrayContaining(["1", "sur", "13"]));
    }
  });

  it("ne coupe jamais un mot ni un chiffre entre deux lignes", () => {
    const text = `Dans le top 11${NB}% des collectionneurs, 1 sur 11 comme toi.`;
    const { lines } = fitPieces(numberPieces(text), { ...options, width: 300 });
    expect(lines.flat().map((p) => p.text)).toEqual(numberPieces(text).map((p) => p.text));
  });
});
