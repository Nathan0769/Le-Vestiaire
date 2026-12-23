import { describe, it, expect } from "vitest";
import { serializeGoal, type SerializeContext } from "@/lib/goals/serialize";
import { computeGoalSlots, summarize, type CollectionEntry } from "@/lib/goals/progress";
import type { CatalogData } from "@/lib/goals/catalog-availability";

const today = new Date("2026-12-23T12:00:00Z");
const lyon2002: CollectionEntry = {
  userJerseyId: "uj1", jerseyId: "j1", clubId: "lyon", season: "2001-02", type: "HOME", version: "REPLICA",
  addedAt: new Date("2026-12-01T10:00:00Z"), imageUrl: "https://img/lyon.jpg", slug: "maillot-lyon-2001-02", leagueId: "ligue-1", name: "Maillot Lyon Domicile 2001-02",
};
const catalog: CatalogData = {
  clubSeasons: new Map([["lyon", new Set(["2001-02", "2010-11"])]]),
  clubs: new Map([["lyon", { name: "Olympique Lyonnais", logoUrl: "l.png", leagueId: "ligue-1" }]]),
};
const ctx = (p: Partial<SerializeContext> = {}): SerializeContext => ({
  title: (kind, values) => (kind === "CLUB_SINCE_2000" ? `${values?.club} depuis 2000` : kind),
  readOnly: false,
  catalog,
  ...p,
});
const goal = (kind: "CHAMPIONS_BIG5" | "CLUB_SINCE_2000" | "CUSTOM", extra: Record<string, unknown> = {}) => ({
  id: `g-${kind}`, userId: "u", kind, clubId: null, title: null, isPublic: true,
  createdAt: new Date("2026-12-01T00:00:00Z"), updatedAt: new Date("2026-12-01T00:00:00Z"), slots: [], ...extra,
});

function computed(g: ReturnType<typeof goal>) {
  const slots = computeGoalSlots(g as never, [lyon2002], catalog, today);
  return { goal: g as never, slots, summary: summarize(slots) };
}

describe("réponse des objectifs", () => {
  it("résume une carte sans les cases, titre résolu côté serveur", () => {
    const card = serializeGoal(computed(goal("CLUB_SINCE_2000", { clubId: "lyon" })), ctx());
    expect(card).toMatchObject({
      id: "g-CLUB_SINCE_2000", kind: "CLUB_SINCE_2000", title: "Olympique Lyonnais depuis 2000",
      club: { id: "lyon", name: "Olympique Lyonnais", logoUrl: "l.png", leagueId: "ligue-1" },
      isPublic: true, readOnly: false, filled: 1, total: 27,
    });
    expect(card.recent).toEqual([
      { userJerseyId: "uj1", jerseyId: "j1", name: "Maillot Lyon Domicile 2001-02", slug: "maillot-lyon-2001-02", imageUrl: "https://img/lyon.jpg", season: "2001-02", type: "HOME", clubId: "lyon", leagueId: "ligue-1" },
    ]);
    expect("slots" in card).toBe(false);
  });

  it("ne sert que des champs du catalogue et l'id de l'exemplaire : ni prix, ni notes, ni version", () => {
    const detail = serializeGoal(computed(goal("CHAMPIONS_BIG5")), ctx(), { detail: true });
    const filled = detail.slots.find((s) => s.state === "filled")!;
    expect(Object.keys(filled.jersey!).sort()).toEqual(["clubId", "imageUrl", "jerseyId", "leagueId", "name", "season", "slug", "type", "userJerseyId"]);
    expect(JSON.stringify(detail)).not.toMatch(/purchase|notes|REPLICA|addedAt/);
  });

  it("groupe les cases Champions par championnat, dans l'ordre des 5 grands", () => {
    const detail = serializeGoal(computed(goal("CHAMPIONS_BIG5")), ctx(), { detail: true });
    expect(detail.groups.map((gr) => gr.label)).toEqual(["Premier League", "LaLiga", "Bundesliga", "Serie A", "Ligue 1"]);
    // N'importe quel maillot du club remplit ses 7 titres (2001-02 à 2007-08).
    expect(detail.groups.find((gr) => gr.id === "ligue-1")).toMatchObject({ filled: 7 });
    const lyon = detail.slots.find((s) => s.key === "ligue-1:2001-02")!;
    expect(lyon).toMatchObject({ label: "Olympique Lyonnais", season: "2001-02", badge: true, state: "filled" });
  });

  it("garde le titre libre du membre et le nom de ses cases", () => {
    const g = goal("CUSTOM", { title: "Mes voyages", slots: [{ id: "s1", label: "Lyon", position: 0, jerseyId: null, userJerseyId: "uj1" }] });
    const detail = serializeGoal(computed(g), ctx(), { detail: true });
    expect(detail.title).toBe("Mes voyages");
    expect(detail.slots[0]).toMatchObject({ slotId: "s1", label: "Lyon", state: "filled" });
  });
});
