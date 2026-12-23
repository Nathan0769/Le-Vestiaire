import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { EyeOff, Lock, Trophy, Globe2, Shield, ListChecks } from "lucide-react";
import type { GoalCard as GoalCardData } from "@/types/goals";
import { GoalProgress } from "@/components/goals/goal-progress";

const KIND_ICON = { CHAMPIONS_BIG5: Trophy, FIFA_NATIONS: Globe2, CLUB_SINCE_2000: Shield, CUSTOM: ListChecks } as const;

/** Carte d'un objectif : titre, progression, 3 derniers maillots qui l'ont fait avancer. */
export function GoalCard({ goal, href }: { goal: GoalCardData; href: string }) {
  const t = useTranslations("Goals.card");
  const Icon = KIND_ICON[goal.kind];
  return (
    <Link
      href={href}
      className="group flex cursor-pointer flex-col gap-4 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40"
    >
      <div className="flex items-start gap-3">
        {goal.club ? (
          <Image src={goal.club.logoUrl} alt="" width={36} height={36} unoptimized className="h-9 w-9 shrink-0 object-contain" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-semibold group-hover:text-primary">{goal.title}</p>
          <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
            {!goal.isPublic && (
              <span className="inline-flex items-center gap-1">
                <EyeOff className="h-3 w-3" />
                {t("private")}
              </span>
            )}
            {goal.readOnly && goal.kind === "CUSTOM" && (
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" />
                {t("readOnly")}
              </span>
            )}
          </div>
        </div>
      </div>
      <GoalProgress filled={goal.filled} total={goal.total} />
      {goal.recent.length > 0 && (
        <div className="flex gap-2">
          {goal.recent.map((j) => (
            <div key={j.userJerseyId ?? j.jerseyId} className="relative h-16 w-14 overflow-hidden rounded-md bg-muted">
              {j.imageUrl && <Image src={j.imageUrl} alt={j.name} fill unoptimized className="object-contain p-1" />}
            </div>
          ))}
        </div>
      )}
    </Link>
  );
}
