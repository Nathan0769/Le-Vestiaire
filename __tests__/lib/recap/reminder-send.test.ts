import { beforeEach, describe, expect, it, vi } from "vitest";
import { resend } from "@/lib/email";
import { campaignDeps } from "@/lib/recap/reminder-send";
import { CampaignStop, TransientSendError } from "@/lib/recap/reminder";

vi.mock("@/lib/email", () => ({ resend: { emails: { send: vi.fn() } }, FROM_EMAIL: "Le Vestiaire <bonjour@example.com>" }));

const mail = { subject: "Objet", html: "<p>Texte</p>", unsubscribeUrl: "https://example.com/api/unsubscribe?userId=u1&token=t" };
const refuse = (error: { name: string; message: string; statusCode: number }) =>
  vi.mocked(resend.emails.send).mockResolvedValue({ data: null, error } as never);

describe("campaignDeps().sendEmail : refus de Resend", () => {
  beforeEach(() => vi.mocked(resend.emails.send).mockReset());

  it("clé refusée (401), même nommée validation_error : arrêt, rien n'est parti", async () => {
    refuse({ name: "validation_error", message: "API key is invalid", statusCode: 401 });
    const sending = campaignDeps().sendEmail("a@example.com", mail, "cle");
    await expect(sending).rejects.toBeInstanceOf(CampaignStop);
    await expect(sending).rejects.toMatchObject({ code: "resend:validation_error 401" });
  });

  it("accès refusé (403) : arrêt", async () => {
    refuse({ name: "invalid_access", message: "Domain not verified", statusCode: 403 });
    await expect(campaignDeps().sendEmail("a@example.com", mail, "cle")).rejects.toBeInstanceOf(CampaignStop);
  });

  it("adresse refusée (422) : échec du compte seulement, avec son code", async () => {
    refuse({ name: "validation_error", message: "Invalid `to` field", statusCode: 422 });
    const sending = campaignDeps().sendEmail("a@example.com", mail, "cle");
    await expect(sending).rejects.not.toBeInstanceOf(CampaignStop);
    await expect(sending).rejects.toThrow("resend:validation_error");
  });

  it("erreur de Resend (500) ou réseau (sans statut) : échec passager, compte pour l'arrêt après trois", async () => {
    refuse({ name: "application_error", message: "Internal", statusCode: 500 });
    await expect(campaignDeps().sendEmail("a@example.com", mail, "cle")).rejects.toBeInstanceOf(TransientSendError);
    vi.mocked(resend.emails.send).mockResolvedValue({ data: null, error: { name: "application_error", message: "fetch failed", statusCode: null } } as never);
    await expect(campaignDeps().sendEmail("a@example.com", mail, "cle")).rejects.toBeInstanceOf(TransientSendError);
  });

  it("adresse refusée (422) : pas un échec passager", async () => {
    refuse({ name: "validation_error", message: "Invalid `to` field", statusCode: 422 });
    await expect(campaignDeps().sendEmail("a@example.com", mail, "cle")).rejects.not.toBeInstanceOf(TransientSendError);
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
