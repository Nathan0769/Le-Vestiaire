"use client";

import { Gift } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useChristmasSeason } from "@/hooks/useChristmasSeason";

/**
 * Bandeau « Ta liste de Noël » sous le haut de l'accueil, en décembre : pousse
 * vers la wishlist cadeau (partage pour un membre, inscription sinon).
 */
export function ChristmasBanner({ isLoggedIn }: { isLoggedIn: boolean }) {
  const t = useTranslations("HomePage.christmas");
  const inSeason = useChristmasSeason();
  if (!inSeason) return null;

  const variant = isLoggedIn ? "member" : "guest";

  return (
    <section aria-label={t(`${variant}.title`)} className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#ead7dc] bg-[#fbf6f4] p-5 dark:border-[#5a1f2b] dark:bg-[#2a1016] sm:px-6">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#6b1e2e]">
          <Gift className="h-6 w-6 text-[#e8cf9c]" aria-hidden />
        </span>
        <div className="min-w-0 flex-[1_1_240px]">
          <p className="text-lg font-bold text-foreground">{t(`${variant}.title`)}</p>
          <p className="text-sm text-muted-foreground">{t(`${variant}.text`)}</p>
        </div>
        <Link
          href={isLoggedIn ? "/wishlist" : "/auth/signUp"}
          className="mx-auto cursor-pointer whitespace-nowrap rounded-lg bg-[#6b1e2e] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#5a1826] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t(`${variant}.cta`)}
        </Link>
      </div>
    </section>
  );
}
