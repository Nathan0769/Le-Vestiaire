import { describe, it, expect, vi, beforeEach } from "vitest";
import { PATCH } from "@/app/api/user-jerseys/[id]/acquisition/route";
import { GET } from "@/app/api/user-jerseys/[id]/route";
import { createTestUser, createTestSetup } from "@/__tests__/helpers/fixtures";
import { cleanDatabase, prismaTest } from "@/__tests__/helpers/db";
import "@/__tests__/setup.integration";

vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (body: object) =>
  new Request("http://localhost/api/user-jerseys/x/acquisition", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });

async function setup(size: "M" | null = "M") {
  const { getCurrentUser } = await import("@/lib/get-current-user");
  const user = await createTestUser();
  const { jersey } = await createTestSetup();
  const item = await prismaTest.userJersey.create({
    data: { userId: user.id, jerseyId: jersey.id, condition: "MINT", notes: "garder", size },
  });
  vi.mocked(getCurrentUser).mockResolvedValue({ id: user.id } as never);
  return { user, item, getCurrentUser };
}

describe("PATCH /api/user-jerseys/[id]/acquisition", () => {
  beforeEach(async () => {
    await cleanDatabase();
    vi.clearAllMocks();
  });

  it("écrit le lieu et le prix sans toucher aux autres champs", async () => {
    const { item } = await setup();
    const res = await PATCH(req({ choice: "VINTED", purchasePrice: 35, purchaseCurrency: "EUR" }), params(item.id));
    expect(res.status).toBe(200);
    const saved = await prismaTest.userJersey.findUniqueOrThrow({ where: { id: item.id } });
    expect(saved.purchaseSource).toBe("VINTED");
    expect(Number(saved.purchasePrice)).toBe(35);
    expect(saved.notes).toBe("garder");
    expect(saved.size).toBe("M");
  });

  it("maillot sans taille enregistrée : la réponse passe quand même", async () => {
    const { item } = await setup(null);
    const res = await PATCH(req({ choice: "VINTED", purchasePrice: 20, purchaseCurrency: "EUR" }), params(item.id));
    expect(res.status).toBe(200);
    const saved = await prismaTest.userJersey.findUniqueOrThrow({ where: { id: item.id } });
    expect(saved.purchaseSource).toBe("VINTED");
    expect(saved.size).toBeNull();
  });

  it("cadeau : coche la case, sans lieu", async () => {
    const { item } = await setup();
    await PATCH(req({ choice: "GIFT" }), params(item.id));
    const saved = await prismaTest.userJersey.findUniqueOrThrow({ where: { id: item.id } });
    expect(saved.isGift).toBe(true);
    expect(saved.purchaseSource).toBeNull();
  });

  it("Autre : garde la précision, privée pour un visiteur", async () => {
    const { item, getCurrentUser } = await setup();
    await PATCH(req({ choice: "OTHER", purchaseSourceDetail: " Marché des Barras " }), params(item.id));
    const saved = await prismaTest.userJersey.findUniqueOrThrow({ where: { id: item.id } });
    expect(saved.purchaseSourceDetail).toBe("Marché des Barras");

    const mine = await (await GET(new Request("http://localhost"), params(item.id))).json();
    expect(mine.purchaseSourceDetail).toBe("Marché des Barras");
    const visitor = await createTestUser();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: visitor.id } as never);
    const theirs = await (await GET(new Request("http://localhost"), params(item.id))).json();
    expect(theirs).not.toHaveProperty("purchaseSourceDetail");
  });

  it("refuse le maillot d'un autre membre et un choix inconnu", async () => {
    const { item, getCurrentUser } = await setup();
    expect((await PATCH(req({ choice: "AMAZON" }), params(item.id))).status).toBe(400);
    const other = await createTestUser();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: other.id } as never);
    expect((await PATCH(req({ choice: "VINTED" }), params(item.id))).status).toBe(404);
    // Propriétaire vérifié avant la validation : rien n'est dit du maillot d'un autre.
    expect((await PATCH(req({ choice: "VINTED", purchasePrice: -5 }), params(item.id))).status).toBe(404);
  });

  it("refuse sans session", async () => {
    const { item, getCurrentUser } = await setup();
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    expect((await PATCH(req({ choice: "VINTED" }), params(item.id))).status).toBe(401);
  });
});
