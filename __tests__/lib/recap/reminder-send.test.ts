import { beforeEach, describe, expect, it, vi } from "vitest";
import { resend } from "@/lib/email";
import { campaignDeps } from "@/lib/recap/reminder-send";
import { AddressRefusedError, CampaignStop } from "@/lib/recap/reminder";

vi.mock("@/lib/email", () => ({ resend: { emails: { send: vi.fn() } }, FROM_EMAIL: "Le Vestiaire <bonjour@example.com>" }));

const mail = { subject: "Objet", html: "<p>Texte</p>", unsubscribeUrl: "https://example.com/api/unsubscribe?userId=u1&token=t" };
const refuse = (error: { name: string; message: string; statusCode: number }) =>
  vi.mocked(resend.emails.send).mockResolvedValue({ data: null, error } as never);

describe("campaignDeps().sendEmail : refus de Resend", () => {
  beforeEach(() => vi.mocked(resend.emails.send).mockReset());
  const stopCode = async (error: { name?: string; message: string; statusCode: number | null }) => {
    vi.mocked(resend.emails.send).mockResolvedValue({ data: null, error } as never);
    const sending = campaignDeps().sendEmail("a@example.com", mail, "cle");
    await expect(sending).rejects.toBeInstanceOf(CampaignStop);
    return ((await sending.catch((e) => e)) as CampaignStop).code;
  };

  it("cas du 16/12 : refus sans name (domaine perdu) : arrêt sans marquer, avec le statut HTTP", async () => {
    expect(await stopCode({ message: "The domain is not verified", statusCode: 422 })).toBe("resend:sans-name 422");
    expect(await stopCode({ name: "", message: "The domain is not verified", statusCode: 422 })).toBe("resend:sans-name 422");
  });

  it("clé refusée, domaine non vérifié, autre 4xx, 5xx, réseau : arrêt, name et statut dans le code", async () => {
    expect(await stopCode({ name: "validation_error", message: "API key is invalid", statusCode: 401 })).toBe("resend:validation_error 401");
    expect(await stopCode({ name: "validation_error", message: "The domain is not verified", statusCode: 403 })).toBe("resend:validation_error 403");
    expect(await stopCode({ name: "validation_error", message: "Invalid `from` field", statusCode: 422 })).toBe("resend:validation_error 422");
    expect(await stopCode({ name: "invalid_idempotency_key", message: "bad key", statusCode: 400 })).toBe("resend:invalid_idempotency_key 400");
    expect(await stopCode({ name: "application_error", message: "Internal", statusCode: 500 })).toBe("resend:application_error 500");
    expect(await stopCode({ name: "application_error", message: "fetch failed", statusCode: null })).toBe("resend:application_error sans-statut");
  });

  it("quota du jour ou du mois : arrêt, code inchangé (reprise le lendemain)", async () => {
    expect(await stopCode({ name: "daily_quota_exceeded", message: "quota", statusCode: 429 })).toBe("resend:daily_quota_exceeded");
  });

  it("adresse refusée (422 sur le champ `to`) : seul échec qui marque le compte", async () => {
    refuse({ name: "validation_error", message: "Invalid `to` field. The email address needs to follow the `email@example.com` format.", statusCode: 422 });
    const sending = campaignDeps().sendEmail("a@example.com", mail, "cle");
    await expect(sending).rejects.toBeInstanceOf(AddressRefusedError);
    await expect(sending).rejects.toThrow("resend:validation_error 422");
  });

  it("essai, sans clé : aucune option d'idempotence", async () => {
    vi.mocked(resend.emails.send).mockResolvedValue({ data: { id: "e" }, error: null } as never);
    await campaignDeps().sendEmail("a@example.com", mail, undefined);
    expect(vi.mocked(resend.emails.send).mock.calls[0][1]).toBeUndefined();
  });

  it("envoi accepté : en-tête de désinscription et clé d'idempotence transmis", async () => {
    vi.mocked(resend.emails.send).mockResolvedValue({ data: { id: "e" }, error: null } as never);
    await campaignDeps().sendEmail("a@example.com", mail, "cle");
    expect(resend.emails.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: "a@example.com", headers: { "List-Unsubscribe": `<${mail.unsubscribeUrl}>` } }),
      { idempotencyKey: "cle" }
    );
  });
});
