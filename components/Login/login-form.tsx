"use client";

import { FormEvent, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { authClient } from "@/lib/auth-client";
import { isValidReturnTo } from "@/lib/auth-gate";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleIcon } from "../icons/Google-icon";
import { AppleSignInButton } from "@/components/auth/apple-sign-in-button";
import { useTranslations } from "next-intl";

interface LoginFormProps extends React.ComponentProps<"div"> {
  returnTo?: string;
}

export function LoginForm({
  className,
  returnTo,
  ...props
}: LoginFormProps) {
  const t = useTranslations("Login");
  const { signIn, loading, signInWithGoogle, signInWithApple } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastLoginMethod] = useState<string | null>(() => authClient.getLastUsedLoginMethod());

  const safeReturnTo = useMemo(
    () => (isValidReturnTo(returnTo) ? returnTo : undefined),
    [returnTo]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await signIn(email, password, safeReturnTo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(message || t("errors.signInError"));
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogle(safeReturnTo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(message || t("errors.googleSignInError"));
    }
  };

  const handleAppleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithApple(safeReturnTo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(message || t("errors.appleSignInError"));
    }
  };

  const signUpHref = safeReturnTo
    ? { pathname: "/auth/signUp" as const, query: { returnTo: safeReturnTo } }
    : "/auth/signUp";

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {errorMsg && (
            <div role="alert" className="mb-4 text-sm text-red-600">{errorMsg}</div>
          )}
          <form onSubmit={handleSubmit}>
            <div className="grid gap-6">
              <div className="flex flex-col gap-4">
                <div className="relative">
                  {lastLoginMethod === "apple" && (
                    <div className="absolute -top-2 right-2 z-10 rounded-md bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                      {t("lastUsed")}
                    </div>
                  )}
                  <AppleSignInButton
                    label={t("signInWithApple")}
                    onClick={handleAppleSignIn}
                  />
                </div>
                <div className="relative">
                  {lastLoginMethod === "google" && (
                    <div className="absolute -top-2 right-2 z-10 rounded-md bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                      {t("lastUsed")}
                    </div>
                  )}
                  <Button
                    variant="outline"
                    className="w-full cursor-pointer"
                    onClick={handleGoogleSignIn}
                  >
                    <GoogleIcon />
                    {t("signInWithGoogle")}
                  </Button>
                </div>
              </div>

              <div className="after:border-border relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t">
                <span className="bg-card text-muted-foreground relative z-10 px-2">
                  {t("orContinueWith")}
                </span>
              </div>

              <div className="grid gap-6">
                <div className="grid gap-3">
                  <Label htmlFor="email">{t("form.email")}</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder={t("form.emailPlaceholder")}
                    value={email}
                    onChange={(e) => setEmail(e.currentTarget.value)}
                    required
                  />
                </div>
                <div className="grid gap-3">
                  <div className="flex items-center">
                    <Label htmlFor="password">{t("form.password")}</Label>
                    <Link
                      href="/auth/forgot-password"
                      className="ml-auto text-sm underline-offset-4 hover:underline"
                    >
                      {t("form.forgotPassword")}
                    </Link>
                  </div>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    required
                  />
                </div>
                <div className="relative">
                  {lastLoginMethod === "credential" && (
                    <div className="absolute -top-2 right-2 z-10 rounded-md bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                      {t("lastUsed")}
                    </div>
                  )}
                  <Button
                    type="submit"
                    className="w-full cursor-pointer"
                    disabled={loading}
                  >
                    {loading ? t("button.loading") : t("button.signIn")}
                  </Button>
                </div>
              </div>

              <div className="text-center text-sm">
                {t("noAccount")}{" "}
                <Link href={signUpHref} className="underline underline-offset-4">
                  {t("createAccount")}
                </Link>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
      <div className="text-muted-foreground text-center text-xs">
        {t("terms.text")}{" "}
        <Link href="/conditions-utilisation" className="underline">
          {t("terms.termsOfService")}
        </Link>{" "}
        {t("terms.and")}{" "}
        <Link href="/politique-confidentialite" className="underline">
          {t("terms.privacyPolicy")}
        </Link>
        .
      </div>
    </div>
  );
}
