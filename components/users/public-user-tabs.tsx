"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Package, Gift, Award, Target } from "lucide-react";
import { useTranslations } from "next-intl";

interface PublicUserTabsProps {
  basePath: string;
  /** Onglet « Objectifs » seulement si le membre a au moins un objectif visible. */
  showGoals?: boolean;
}

export function PublicUserTabs({ basePath, showGoals = false }: PublicUserTabsProps) {
  const pathname = usePathname();
  const t = useTranslations("PublicCollection.tabs");
  const tGoals = useTranslations("Goals.nav");

  const tabs = [
    {
      label: t("collection"),
      href: `${basePath}/collection`,
      icon: Package,
      active: pathname.endsWith("/collection"),
    },
    {
      label: t("wishlist"),
      href: `${basePath}/wishlist`,
      icon: Gift,
      active: pathname.endsWith("/wishlist"),
    },
    {
      label: t("achievements"),
      href: `${basePath}/achievements`,
      icon: Award,
      active: pathname.endsWith("/achievements"),
    },
    ...(showGoals
      ? [{ label: tGoals("tab"), href: `${basePath}/goals`, icon: Target, active: pathname.includes("/goals") }]
      : []),
  ];

  return (
    <div className="flex gap-1 border-b border-border">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab.active
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            <Icon className="w-4 h-4" />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
