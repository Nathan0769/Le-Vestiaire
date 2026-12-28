import { describe, expect, it } from "vitest";
import { feedJerseyPhotos } from "@/lib/feed/jersey-photos";

const sign = async (path: string) => `https://signed.test/${path}`;

describe("feedJerseyPhotos", () => {
  it("sans photo perso : liste vide et customPhotoUrl null", async () => {
    expect(await feedJerseyPhotos([], sign)).toEqual({ customPhotoUrl: null, photoUrls: [] });
  });

  it.each([1, 2, 4])("%i photo(s) : toutes, dans l'ordre de la collection", async (count) => {
    const paths = Array.from({ length: count }, (_, i) => `${i}.jpg`);
    const { photoUrls } = await feedJerseyPhotos(paths, sign);
    expect(photoUrls).toEqual(paths.map((path) => `https://signed.test/${path}`));
  });

  it("customPhotoUrl reste la première photo (apps installées)", async () => {
    const { customPhotoUrl, photoUrls } = await feedJerseyPhotos(["a.jpg", "b.jpg"], sign);
    expect(customPhotoUrl).toBe("https://signed.test/a.jpg");
    expect(customPhotoUrl).toBe(photoUrls[0]);
  });

  it("garde l'ordre même si la première signature finit en dernier", async () => {
    const slowFirst = async (path: string) => {
      await new Promise((resolve) => setTimeout(resolve, path === "a.jpg" ? 20 : 0));
      return path;
    };
    expect((await feedJerseyPhotos(["a.jpg", "b.jpg"], slowFirst)).photoUrls).toEqual(["a.jpg", "b.jpg"]);
  });

  it("signe en parallèle, pas une par une", async () => {
    let running = 0;
    let peak = 0;
    const tracked = async (path: string) => {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return path;
    };
    await feedJerseyPhotos(["a", "b", "c", "d"], tracked);
    expect(peak).toBe(4);
  });
});
