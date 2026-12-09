import { createAuthClient } from "better-auth/react";
import { adminClient, lastLoginMethodClient } from "better-auth/client/plugins";
import { currentSignupContext } from "@/lib/signup-context-client";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_BETTER_AUTH_URL!,
  plugins: [adminClient(), lastLoginMethodClient()],
});

export type SocialProvider = "google" | "apple";

export const handleSocialSignIn = async (
  provider: SocialProvider,
  returnTo?: string
) => {
  // Toujours passer par l'onboarding après OAuth : sans callbackURL,
  // Better Auth redirige vers la home et saute la sélection du club favori.
  const callbackURL = returnTo
    ? `/auth/onboarding?returnTo=${encodeURIComponent(returnTo)}`
    : "/auth/onboarding";
  const { error } = await authClient.signIn.social({
    provider,
    callbackURL,
    errorCallbackURL: "/auth/login",
    // Relu au retour du fournisseur si le compte est créé (source d'inscription)
    additionalData: { signupContext: currentSignupContext(returnTo) },
  });
  if (error) console.error(error);
};

export const handleGoogleSignIn = (returnTo?: string) =>
  handleSocialSignIn("google", returnTo);
