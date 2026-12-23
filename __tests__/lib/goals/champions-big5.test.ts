import { describe, it, expect } from "vitest";
import {
  BIG5_LEAGUE_IDS,
  CHAMPIONS_BIG5,
  CHAMPIONS_FIRST_SEASON,
  CHAMPIONS_LAST_SEASON,
  UNASSIGNED_TITLES,
  championSeasons,
} from "@/lib/goals/champions-big5";

const seasons = championSeasons();

describe("champions des 5 grands championnats", () => {
  it("couvre chaque saison de la première à la dernière terminée, sans trou", () => {
    expect(seasons[0]).toBe(CHAMPIONS_FIRST_SEASON);
    expect(seasons[seasons.length - 1]).toBe(CHAMPIONS_LAST_SEASON);
    const present = new Set(CHAMPIONS_BIG5.map((c) => c.season));
    const missing = seasons.filter((s) => !present.has(s));
    expect(missing).toEqual([]);
  });

  it("a un champion par ligue et par saison, sauf titre non attribué", () => {
    const gaps: string[] = [];
    for (const season of seasons) {
      for (const leagueId of BIG5_LEAGUE_IDS) {
        const n = CHAMPIONS_BIG5.filter((c) => c.season === season && c.leagueId === leagueId).length;
        const unassigned = UNASSIGNED_TITLES.some((u) => u.season === season && u.leagueId === leagueId);
        if (n !== (unassigned ? 0 : 1)) gaps.push(`${leagueId} ${season} : ${n}`);
      }
    }
    expect(gaps).toEqual([]);
  });

  it("n'utilise que des saisons au format du catalogue (AAAA-AA)", () => {
    const bad = CHAMPIONS_BIG5.filter((c) => !/^\d{4}-\d{2}$/.test(c.season));
    expect(bad).toEqual([]);
  });
});
