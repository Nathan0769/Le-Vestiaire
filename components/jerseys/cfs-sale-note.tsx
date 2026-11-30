"use client";

import { useTranslations } from "next-intl";
import { Copy } from "lucide-react";
import { useCfsSaleActive } from "@/hooks/useCfsSaleActive";
import { useCopyCfsCode } from "@/hooks/useCopyCfsCode";
import { CFS_SALE } from "@/lib/cfs-sale";
import { cn } from "@/lib/utils";

interface CfsSaleNoteProps {
  /** Lien affilié CFS, déjà marqué de son emplacement. */
  href: string;
  className?: string;
}

/** Coupon de la promo CFS en cours : un clic copie le code et ouvre le lien affilié. */
export function CfsSaleNote({ href, className }: CfsSaleNoteProps) {
  const t = useTranslations("CfsSale");
  const active = useCfsSaleActive();
  const copyCode = useCopyCfsCode();
  if (!active) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      onClick={copyCode}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#C9A84C]/40 bg-[#15171f] py-1.5 pl-2.5 pr-1.5 text-sm font-semibold text-white transition-colors hover:border-[#C9A84C]",
        className
      )}
    >
      <span>{t("label", { percent: CFS_SALE.percent })}</span>
      <strong className="flex items-center gap-1 rounded-md bg-[#C9A84C] px-1.5 py-1 font-bold text-[#15171f]">
        {CFS_SALE.promoCode}
        <Copy className="h-3 w-3" aria-hidden />
      </strong>
    </a>
  );
}
