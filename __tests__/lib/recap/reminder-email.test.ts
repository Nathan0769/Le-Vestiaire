import { describe, expect, it } from "vitest";
import { EMAIL_LOGO_URL } from "@/emails/reminder-no-jersey";
import { buildRecapReminderEmail } from "@/lib/recap/reminder-email";

describe("buildRecapReminderEmail", () => {
  it("le message du compte, dans sa langue, bouton vers le catalogue de cette langue", async () => {
    const { subject, html } = await buildRecapReminderEmail({ message: "season", locale: "en", userId: "u1" });
    expect(subject).toBe("Add your gifts before the 31st so they count");
    expect(html).toContain('lang="en"');
    expect(html).toMatch(/href="[^"]+\/en\/jerseys"/);
  });

  it("objet de chaque message", async () => {
    const subjects = await Promise.all(
      (["season", "locker", "empty"] as const).map(async (message) => (await buildRecapReminderEmail({ message, locale: "fr", userId: "u1" })).subject)
    );
    expect(subjects).toEqual([
      "Ajoute tes cadeaux avant le 31 pour qu'ils comptent",
      "Ajoute un maillot avant le 31 pour avoir ta saison 2026",
      "Ajoute un maillot avant le 31 pour avoir ta saison 2026",
    ]);
  });

  it("compte vide : titre identique à l'objet, plus de « bilan à débloquer », dans les 7 langues", async () => {
    for (const locale of ["fr", "en", "es", "de", "it", "nl", "pt"] as const) {
      const { subject, html } = await buildRecapReminderEmail({ message: "empty", locale, userId: "u1" });
      expect(html).toContain(subject.replace(/'/g, "&#x27;"));
      expect(html).not.toMatch(/bilan|recap|resumen|Rückblick|riepilogo|overzicht|resumo|unlock|desbloq|freischalt|sblocc|ontgrendel/i);
    }
  });

  it("bas de l'e-mail : « tu as un compte sur Le Vestiaire »", async () => {
    const { html } = await buildRecapReminderEmail({ message: "empty", locale: "fr", userId: "u1" });
    expect(html).toContain("Tu reçois cet e-mail car tu as un compte sur Le Vestiaire.");
  });

  it("lien de désinscription, aucun paramètre de suivi", async () => {
    const { html, unsubscribeUrl } = await buildRecapReminderEmail({ message: "empty", locale: "fr", userId: "u1" });
    expect(unsubscribeUrl).toContain("/api/unsubscribe?userId=u1&token=");
    expect(html).toContain("/api/unsubscribe?userId=u1&amp;token=");
    expect(html).not.toMatch(/utm_|[?&]ref=/);
  });

  it("une seule image, le logo, à la même adresse pour tous (pas de pixel de suivi)", async () => {
    const { html } = await buildRecapReminderEmail({ message: "locker", locale: "it", userId: "u1" });
    const sources = [...html.matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1]);
    expect(sources).toEqual([EMAIL_LOGO_URL]);
  });

  it("ni montant ni mention de Supporter", async () => {
    for (const message of ["season", "locker", "empty"] as const) {
      const { html } = await buildRecapReminderEmail({ message, locale: "fr", userId: "u1" });
      expect(html).not.toMatch(/Supporter|€/);
    }
  });
});
