import * as React from "react";
import { Body, Button, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import { EMAIL_LOGO_URL } from "./reminder-no-jersey";

/** Textes déjà traduits dans la langue du compte (messages/*.json, `Emails.recapReminder` et `Emails.footer`). */
export interface RecapReminderTexts {
  preview: string;
  tagline: string;
  kicker: string;
  title: string;
  text: string;
  cta: string;
  footerReason: string;
  unsubscribe: string;
}

interface RecapReminderEmailProps {
  lang: string;
  texts: RecapReminderTexts;
  ctaUrl: string;
  unsubscribeUrl: string;
}

/**
 * Rappel avant « Ta saison 2026 » (du 15/12 au 29/12). Aucun pixel ni lien de suivi (CNIL) : le logo est la seule
 * image, à la même adresse pour tous ; liens nus.
 */
export function RecapReminderEmail({ lang, texts, ctaUrl, unsubscribeUrl }: RecapReminderEmailProps) {
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{texts.preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Img src={EMAIL_LOGO_URL} width="56" height="56" alt="Le Vestiaire" style={logo} />
            <Text style={wordmark}>LE VESTIAIRE</Text>
            <Text style={tagline}>{texts.tagline}</Text>
          </Section>

          <Section style={hero}>
            <Text style={kicker}>{texts.kicker}</Text>
            <Text style={title}>{texts.title}</Text>
            <Text style={lead}>{texts.text}</Text>
          </Section>

          <Section style={ctaWrap}>
            <Button style={button} href={ctaUrl}>
              {texts.cta}
            </Button>
          </Section>

          <Section style={footerWrap}>
            <Hr style={hr} />
            <Text style={footer}>
              {texts.footerReason}{" "}
              <Link href={unsubscribeUrl} style={footerLink}>
                {texts.unsubscribe}
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export default RecapReminderEmail;

// Couleurs du récap : bleu nuit et or, aplats seulement.
const NIGHT = "#0A1428";
const GOLD = "#D9BE96";

const main: React.CSSProperties = {
  backgroundColor: "#eceef2",
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
  padding: "24px 0",
};
const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  maxWidth: "560px",
  borderRadius: "16px",
  overflow: "hidden",
};
const header: React.CSSProperties = { backgroundColor: NIGHT, padding: "28px 28px 22px", textAlign: "center" };
const logo: React.CSSProperties = {
  display: "block",
  margin: "0 auto 12px",
  borderRadius: "12px",
  // Visible si les images sont bloquées (Outlook par défaut)
  color: GOLD,
  fontSize: "14px",
  fontWeight: 700,
};
const wordmark: React.CSSProperties = { margin: 0, color: GOLD, fontSize: "15px", fontWeight: 800, letterSpacing: "4px" };
const tagline: React.CSSProperties = { margin: "8px 0 0", color: "#A9B3C7", fontSize: "13px", lineHeight: "18px" };
const hero: React.CSSProperties = { padding: "30px 32px 6px" };
const kicker: React.CSSProperties = {
  margin: "0 0 8px",
  fontSize: "12px",
  fontWeight: 700,
  letterSpacing: "1px",
  textTransform: "uppercase",
  color: "#8A6D3B",
};
const title: React.CSSProperties = { margin: "0 0 12px", fontSize: "26px", lineHeight: "1.2", fontWeight: 800, color: NIGHT };
const lead: React.CSSProperties = { margin: 0, fontSize: "15.5px", lineHeight: "25px", color: "#3F4A5C" };
const ctaWrap: React.CSSProperties = { padding: "26px 32px 8px", textAlign: "center" };
const button: React.CSSProperties = {
  backgroundColor: GOLD,
  borderRadius: "10px",
  color: NIGHT,
  fontSize: "15px",
  fontWeight: 700,
  textDecoration: "none",
  textAlign: "center",
  display: "inline-block",
  padding: "14px 28px",
};
const footerWrap: React.CSSProperties = { padding: "28px 32px 28px" };
const hr: React.CSSProperties = { borderColor: "#e3e6ec", margin: "0 0 18px" };
const footer: React.CSSProperties = { margin: 0, fontSize: "12.5px", lineHeight: "19px", color: "#7C8698" };
const footerLink: React.CSSProperties = { color: "#7C8698" };
