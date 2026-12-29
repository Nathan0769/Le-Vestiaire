import { describe, it, expect, vi, afterEach } from "vitest";
import { uniqueTestSuffix } from "@/__tests__/helpers/unique-suffix";

describe("uniqueTestSuffix", () => {
  afterEach(() => vi.useRealTimers());

  it("reste unique pour 1000 comptes créés dans la même milliseconde", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T12:00:00Z"));
    const names = Array.from({ length: 1000 }, () => `test-${uniqueTestSuffix()}`);
    expect(new Set(names).size).toBe(1000);
  });

  it("donne un nom d'utilisateur de 20 caractères au plus, en minuscules et chiffres", () => {
    const name = `test-${uniqueTestSuffix()}`;
    expect(name.length).toBeLessThanOrEqual(20);
    expect(name).toMatch(/^test-[a-z0-9]+$/);
  });
});
