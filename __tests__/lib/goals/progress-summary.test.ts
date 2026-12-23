import { describe, it, expect } from "vitest";
import { summarize, type SlotView, type CollectionEntry } from "@/lib/goals/progress";

const e = (id: string, day: number): CollectionEntry => ({
  userJerseyId: id,
  jerseyId: `j-${id}`,
  clubId: "c",
  season: "2020-21",
  type: "HOME",
  version: "REPLICA",
  addedAt: new Date(Date.UTC(2026, 0, day)),
  imageUrl: `https://img/${id}.jpg`,
});

const s = (state: SlotView["state"], displayed: CollectionEntry | null = null): SlotView => ({
  key: Math.random().toString(),
  group: null,
  clubId: null,
  season: null,
  state,
  displayed,
  badge: false,
  others: 0,
  seasonInCatalog: state !== "comingSoon",
});

describe("résumé d'un objectif", () => {
  it("compte les cases remplies sur le total", () => {
    const r = summarize([s("filled", e("a", 1)), s("empty"), s("comingSoon")]);
    expect([r.filled, r.total]).toEqual([1, 3]);
  });

  it("exclut les cases « bientôt au catalogue » du seuil de succès", () => {
    const r = summarize([s("filled", e("a", 1)), s("empty"), s("comingSoon")]);
    expect(r.achievementTotal).toBe(2);
  });

  it("date l'avancée au maillot le plus récent qui remplit une case", () => {
    const r = summarize([s("filled", e("a", 3)), s("filled", e("b", 9)), s("empty")]);
    expect(r.lastAdvancedAt?.toISOString()).toBe(new Date(Date.UTC(2026, 0, 9)).toISOString());
    expect(summarize([s("empty")]).lastAdvancedAt).toBeNull();
  });

  it("donne les 3 derniers maillots ajoutés, sans doublon", () => {
    const b = e("b", 9);
    const r = summarize([s("filled", e("a", 3)), s("filled", b), s("filled", b), s("filled", e("c", 5)), s("filled", e("d", 1))]);
    expect(r.recent.map((x) => x.userJerseyId)).toEqual(["b", "c", "a"]);
  });
});
