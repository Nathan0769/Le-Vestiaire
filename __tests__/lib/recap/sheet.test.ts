import { describe, expect, it } from "vitest";
import recap from "@/contracts/fixtures/recap.json";
import reduced from "@/contracts/fixtures/recap.reduced.json";
import { sheetRows } from "@/lib/recap/sheet";
import type { RecapScreen } from "@/types/recap";

type Final = Extract<RecapScreen, { type: "final" }>;
const finalOf = (f: { recap: { screens: unknown[] } }) => (f.recap.screens as RecapScreen[]).find((s) => s.type === "final") as Final;
const t = (key: string, values?: Record<string, string | number>) => key + (values ? `(${Object.values(values).join(",")})` : "");
const full = finalOf(recap as never);

describe("sheetRows", () => {
  it("le nombre d'abord, puis au plus 5 lignes", () => {
    const rows = sheetRows({ screen: full, kind: "SEASON", t, locale: "fr" });
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual({ label: "Recap.final.countLabel", value: "24", detail: "Recap.match.final.top(11)" });
    expect(rows.map((r) => r.value)).toContain("LACAZETTE 10");
  });

  it("joueur : nombre de maillots en toutes lettres, comme le mois record", () => {
    const rows = sheetRows({ screen: full, kind: "SEASON", t, locale: "fr" });
    expect(rows.find((r) => r.label === "Recap.final.player")).toEqual({
      label: "Recap.final.player",
      value: "LACAZETTE 10",
      detail: "Recap.final.monthSub(4)",
    });
  });

  it("joueur masqué : absent, la ligne suivante prend sa place", () => {
    const rows = sheetRows({ screen: { ...full, player: null }, kind: "SEASON", t, locale: "fr" });
    expect(JSON.stringify(rows)).not.toContain("LACAZETTE");
    expect(rows).toHaveLength(6);
  });

  it("« Ton vestiaire » : jamais de comparaison", () => {
    const rows = sheetRows({ screen: full, kind: "LOCKER", t, locale: "fr" });
    expect(rows[0]).toEqual({ label: "Recap.final.lockerCountLabel", value: "24", detail: "" });
  });

  it("un seul maillot : club, saison, mois d'ajout", () => {
    const rows = sheetRows({ screen: finalOf(reduced as never), kind: "SEASON", t, locale: "fr" });
    expect(rows.map((r) => r.label)).toEqual(expect.arrayContaining(["Recap.final.firstJersey", "Recap.final.jerseySeason"]));
    expect(rows.length).toBeLessThanOrEqual(3);
  });
});
