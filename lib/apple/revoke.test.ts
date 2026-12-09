import { generateKeyPairSync } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Clé générée à l'exécution : jamais de clé privée en dur dans le dépôt.
const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const P8 = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function clientIdOf(init: RequestInit | undefined): string | null {
  return new URLSearchParams(String(init?.body)).get("client_id");
}

describe("revokeAppleToken", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("APPLE_SIGNIN_KEY_ID", "KEYID12345");
    vi.stubEnv("APPLE_SIGNIN_TEAM_ID", "TEAMID1234");
    vi.stubEnv("APPLE_SIGNIN_P8", P8);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("révoque un token émis pour le site (Services ID) quand celui de l'app est refusé", async () => {
    const calls: (string | null)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const clientId = clientIdOf(init);
        calls.push(clientId);
        return new Response(null, { status: clientId === "fr.levestiaire.web" ? 200 : 400 });
      })
    );

    const { revokeAppleToken } = await import("@/lib/apple/revoke");

    expect(await revokeAppleToken("refresh-token-web")).toBe(true);
    expect(calls).toEqual(["fr.levestiaire.app", "fr.levestiaire.web"]);
  });
});

describe("appleWebClientSecretOrEmpty", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renvoie une chaîne vide au lieu de planter si la clé est mal formée", async () => {
    vi.resetModules();
    vi.stubEnv("APPLE_SIGNIN_KEY_ID", "KEYID12345");
    vi.stubEnv("APPLE_SIGNIN_TEAM_ID", "TEAMID1234");
    vi.stubEnv("APPLE_SIGNIN_P8", "pas une clé");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { appleWebClientSecretOrEmpty } = await import("@/lib/apple/client-secret");

    expect(appleWebClientSecretOrEmpty()).toBe("");
  });
});
