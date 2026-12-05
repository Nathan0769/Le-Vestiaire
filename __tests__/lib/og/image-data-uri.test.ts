// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { fetchImageAsDataUri, safeLogUrl } from "@/lib/og/image-data-uri";
import { homeQrDataUri } from "@/lib/og/qr";

async function serve(body: Buffer, type = "image/png", status = 200) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array(body), { status, headers: { "content-type": type } })));
}
const png = (size: number, alpha = 255) =>
  sharp({ create: { width: size, height: size, channels: 4, background: { r: 10, g: 20, b: 40, alpha: alpha / 255 } } })
    .png()
    .toBuffer();
const decode = (uri: string) => sharp(Buffer.from(uri.split(",")[1], "base64")).metadata();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchImageAsDataUri", () => {
  it("réduit l'image à 400 px par défaut, en PNG", async () => {
    await serve(await png(1000));
    const uri = await fetchImageAsDataUri("https://cdn.test/a.webp");
    expect(uri).toMatch(/^data:image\/png;base64,/);
    expect((await decode(uri!)).width).toBe(400);
  });

  it("accepte une autre taille et garde la transparence", async () => {
    await serve(await png(1000, 0));
    const meta = await decode((await fetchImageAsDataUri("https://cdn.test/a.webp", { maxPx: 800 }))!);
    expect([meta.width, meta.hasAlpha]).toEqual([800, true]);
  });

  it("n'agrandit pas une petite image", async () => {
    await serve(await png(100));
    expect((await decode((await fetchImageAsDataUri("https://cdn.test/a.png"))!)).width).toBe(100);
  });

  it.each([
    ["une erreur HTTP", "image/png", 404],
    ["un contenu qui n'est pas une image", "text/html", 200],
  ])("rend null pour %s", async (_, type, status) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await serve(await png(10), type, status);
    expect(await fetchImageAsDataUri("https://cdn.test/a.png")).toBeNull();
  });

  it("rend null pour une image illisible", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await serve(Buffer.from("pas une image"));
    expect(await fetchImageAsDataUri("https://cdn.test/a.png")).toBeNull();
  });
});

describe("safeLogUrl", () => {
  it("retire la signature d'une adresse présignée", () => {
    expect(safeLogUrl("https://r2.test/a.png?X-Amz-Signature=abc")).toBe("https://r2.test/a.png");
  });
});

describe("homeQrDataUri", () => {
  it("rend un QR code PNG de 240 px", async () => {
    const meta = await decode(await homeQrDataUri("https://le-vestiaire-foot.fr"));
    expect([meta.format, meta.width]).toEqual(["png", 240]);
  });
});
