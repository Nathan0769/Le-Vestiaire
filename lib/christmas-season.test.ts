import { describe, it, expect } from "vitest";
import { isChristmasSeason } from "@/lib/christmas-season";

describe("isChristmasSeason", () => {
  it("starts on 1 December at midnight in Paris", () => {
    // 1er déc. 00:00 à Paris = 30 nov. 23:00 UTC (heure d'hiver)
    expect(isChristmasSeason(new Date("2026-11-30T23:00:00Z"))).toBe(true);
  });

  it("is still November one minute before, in Paris", () => {
    expect(isChristmasSeason(new Date("2026-11-30T22:59:00Z"))).toBe(false);
  });

  it("lasts until 31 December 23:59 in Paris", () => {
    expect(isChristmasSeason(new Date("2026-12-31T22:59:00Z"))).toBe(true);
  });

  it("ends on 1 January at midnight in Paris", () => {
    expect(isChristmasSeason(new Date("2026-12-31T23:00:00Z"))).toBe(false);
  });
});
