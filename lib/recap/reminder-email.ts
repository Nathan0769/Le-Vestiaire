import { render } from "@react-email/components";
import { localizedPath } from "@/lib/site-url";
import { createTranslator } from "next-intl";
import { RecapReminderEmail } from "@/emails/recap-reminder";
import type { Locale } from "@/i18n/locales";
import { APP_URL, buildUnsubscribeUrl } from "@/lib/email";

export type RecapReminderMessage = "season" | "locker" | "empty";

/**
 * E-mail du rappel dans la langue du compte. Textes : messages/*.json, `Emails.recapReminder`,
 * `Emails.common.tagline` et `Emails.footer.unsubscribe`. Le bouton ouvre le catalogue : l'ajout se fait depuis la fiche d'un maillot.
 */
export async function buildRecapReminderEmail(input: {
  message: RecapReminderMessage;
  locale: Locale;
  userId: string;
}): Promise<{ subject: string; html: string; unsubscribeUrl: string }> {
  const { message, locale, userId } = input;
  // Hors requête (script) : messages chargés directement, sans la config de requête next-intl
  const messages = (await import(`@/messages/${locale}.json`)).default;
  const t = createTranslator({ locale, messages, namespace: "Emails.recapReminder" });
  const common = createTranslator({ locale, messages, namespace: "Emails.common" });
  const footer = createTranslator({ locale, messages, namespace: "Emails.footer" });
  const unsubscribeUrl = buildUnsubscribeUrl(userId);

  const html = await render(
    RecapReminderEmail({
      lang: locale,
      texts: {
        preview: t(`${message}.preview`),
        tagline: common("tagline"),
        kicker: t("kicker"),
        title: t(`${message}.title`),
        text: t(`${message}.text`),
        cta: t(`${message}.cta`),
        footerReason: t("footerReason"),
        unsubscribe: footer("unsubscribe"),
      },
      ctaUrl: `${APP_URL}${localizedPath(locale, "/jerseys")}`,
      unsubscribeUrl,
    })
  );
  return { subject: t(`${message}.subject`), html, unsubscribeUrl };
}
