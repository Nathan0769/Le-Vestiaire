import type { LucideIcon } from "lucide-react";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export type RecapBannerVariant = "banner" | "card";

/** Bandeau fin sur l'accueil, carte sur la page Collection : teaser, puis entrée du récap. */
export function RecapBanner({ variant, title, text, action }: {
  variant: RecapBannerVariant;
  title: string;
  text: string;
  action?: { href: string; label: string; icon: LucideIcon };
}) {
  const isCard = variant === "card";
  return (
    <section
      aria-label={title}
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
        <p className={cn("font-bold text-white", isCard ? "text-lg" : "text-base")}>{title}</p>
        <p className="text-sm text-[#D9BE96]">{text}</p>
      </div>
      {action && (
        <Link
          href={action.href}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#D9BE96] px-4 text-sm font-semibold text-[#0A1428] transition-colors hover:bg-[#E6D0AE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9BE96]"
        >
          <action.icon className="h-4 w-4" aria-hidden />
          {action.label}
        </Link>
      )}
    </section>
  );
}
