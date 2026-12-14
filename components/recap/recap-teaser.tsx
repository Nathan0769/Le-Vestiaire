import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { recapTeaser } from "@/lib/recap/window";
import { cn } from "@/lib/utils";

/**
 * « Ta saison 2026, le 4 janvier » : bandeau fin sur l'accueil, carte sur la page Collection.
 * Réservé aux membres connectés. Rendu par le serveur, sans lecture en base.
 */
export function RecapTeaser({ variant }: { variant: "banner" | "card" }) {
  const t = useTranslations("Recap.teaser");
  const teaser = recapTeaser();
  if (!teaser) return null;

  const isCard = variant === "card";

  return (
    <section
      aria-label={t("title")}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-[#D9BE96]/60 bg-[#0A1428]",
        isCard ? "p-4 sm:p-5" : "px-4 py-3"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-xl bg-[#D9BE96] font-extrabold text-[#0A1428]",
          isCard ? "h-12 w-12 text-lg" : "h-9 w-9 text-sm"
        )}
      >
        90&apos;
      </span>
      <div className="min-w-0 flex-[1_1_200px]">
        <p className={cn("font-bold text-white", isCard ? "text-lg" : "text-base")}>{t("title")}</p>
        <p className="text-sm text-[#D9BE96]">{t(teaser)}</p>
      </div>
      {teaser === "add" && (
        <Link
          href="/jerseys"
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#D9BE96] px-4 text-sm font-semibold text-[#0A1428] transition-colors hover:bg-[#E6D0AE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9BE96]"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t("cta")}
        </Link>
      )}
    </section>
  );
}
