// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { screenMinute, shownJerseys } from "@/lib/recap/images/render";
import type { RecapResponse, RecapScreen } from "@/types/recap";

// Jamais de cadre blanc (choix de Nathan, 02/12/2026) : un maillot sans détourage chargé n'est pas dessiné.
const screens = (JSON.parse(readFileSync("contracts/fixtures/recap.json", "utf8")) as RecapResponse).recap!.screens;
const of = <T extends RecapScreen["type"]>(type: T) => screens.find((s) => s.type === type) as Extract<RecapScreen, { type: T }>;

describe("shownJerseys", () => {
  it("retire des listes les maillots sans image détourée", () => {
    const count = of("count");
    const kept = count.jerseys[1].jerseyId;
    const shown = shownJerseys(count, { [kept]: { src: "data:image/png;base64,AA" } });
    expect(shown.type === "count" && shown.jerseys.map((j) => j.jerseyId)).toEqual([kept]);
  });

  it("vide la liste quand aucun maillot n'est détouré", () => {
    const club = of("club");
    const shown = shownJerseys(club, {});
    expect(shown.type === "club" && shown.jerseys).toEqual([]);
  });
});

describe("screenMinute", () => {
  const recap = (JSON.parse(readFileSync("contracts/fixtures/recap.json", "utf8")) as RecapResponse).recap!;
  const all = { showUsername: true, showPlayer: true };

  it("donne 1' à l'intro et 90' à la carte finale", () => {
    expect(screenMinute(recap.screens, of("intro"), all)).toEqual({ minute: 1, added: 0 });
    expect(screenMinute(recap.screens, screens.find((s) => s.type === "final")!, all)).toEqual({ minute: 90, added: 0 });
  });

  it("suit les écrans montrés : sans l'écran joueur, les minutes changent", () => {
    const wish = of("wish");
    const shown = screenMinute(recap.screens, wish, all);
    const hidden = screenMinute(recap.screens, wish, { ...all, showPlayer: false });
    expect(hidden).not.toEqual(shown);
  });
});
