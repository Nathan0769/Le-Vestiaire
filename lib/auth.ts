import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { admin as adminPlugin, lastLoginMethod, bearer } from "better-auth/plugins";
import { render } from "@react-email/components";
import prisma from "./prisma";
import { resend, FROM_EMAIL, APP_URL } from "./email";
import { ResetPasswordEmail } from "@/emails/reset-password";
import { generateSlugBasedUsername } from "@/lib/username-generator";
import { googleClientIds } from "@/lib/mobile-oauth";
import { captureSignupAttribution, saveSignupAttribution } from "@/lib/signup-attribution-hook";
import { signupLocaleFromHeaders } from "@/lib/account-locale";
import {
  APPLE_CLIENT_ID,
  APPLE_WEB_CLIENT_ID,
  appleWebClientSecretOrEmpty,
} from "@/lib/apple/client-secret";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  user: {
    additionalFields: {
      username: { type: "string", required: false, input: false },
      usernameGenerated: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: false,
      },
      // Langue des e-mails (docs/specs/2026-11-18-relances-traduites.md), fixée par le hook
      locale: { type: "string", required: false, input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          // Source de l'inscription (docs/specs/2026-11-18-source-inscription.md)
          await captureSignupAttribution(ctx);
          const username = await generateSlugBasedUsername(user.name ?? null);
          return {
            data: {
              ...user,
              username,
              usernameGenerated: true,
              locale: signupLocaleFromHeaders(ctx?.headers),
            },
          };
        },
        after: async (user, ctx) => {
          await saveSignupAttribution(user.id, ctx);
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      // Seuls nos domaines officiels sont autorisés comme redirectTo
      const allowedOrigins = [APP_URL, "levestiaire://"];
      const isAllowed = allowedOrigins.some((origin) => url.startsWith(origin));
      if (!isAllowed) return;

      const html = await render(ResetPasswordEmail({ url }));
      await resend.emails.send({
        from: FROM_EMAIL,
        to: user.email,
        subject: "Réinitialisation de votre mot de passe",
        html,
      });
    },
  },
  magicLink: {
    enabled: false,
    redirectTo: process.env.NEXT_PUBLIC_BASE_URL! + "/auth/callback",
  },
  socialProviders: {
    google: {
      prompt: "select_account",
      accessType: "offline",
      // Web en tête (URL d'autorisation du site) + client iOS : l'app envoie
      // un idToken Google natif à /sign-in/social, audience = client iOS.
      clientId: googleClientIds(process.env.GOOGLE_CLIENT_ID as string),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
    // Sign in with Apple : flux natif (app iOS, idToken dont l'audience est
    // le bundle id) et flux web (site, Services ID). Même identifiant Apple
    // des deux côtés : un compte créé sur iOS se connecte au site.
    // docs/specs/2026-12-09-apple-sign-in-web.md
    apple: {
      clientId: APPLE_WEB_CLIENT_ID,
      clientSecret: appleWebClientSecretOrEmpty(),
      appBundleIdentifier: APPLE_CLIENT_ID,
      audience: [APPLE_CLIENT_ID, APPLE_WEB_CLIENT_ID],
    },
  },
  plugins: [
    adminPlugin({
      defaultRole: "user", // Rôle par défaut pour les nouveaux utilisateurs
      impersonationSessionDuration: 60 * 60, // 1 heure (en secondes)
    }),
    lastLoginMethod({
      storeInDatabase: true,
      maxAge: 2592000, // 30 jours
    }),
    // Permet aux clients mobiles d'utiliser Authorization: Bearer <token>
    bearer(),
  ],
  trustedOrigins: [
    // Apple renvoie sur /callback/apple en POST depuis son domaine
    "https://appleid.apple.com",
    "levestiaire://",
    "exp+le-vestiaire-mobile://",
  ],
  secret: process.env.BETTER_AUTH_SECRET!,
  url: process.env.BETTER_AUTH_URL!,
});
