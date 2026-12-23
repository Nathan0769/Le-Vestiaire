import { cn } from "@/lib/utils";

/** Barre de progression pleine, sans dégradé. */
export function GoalProgress({ filled, total, className }: { filled: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={filled} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm font-medium tabular-nums text-muted-foreground">
        {filled}/{total}
      </span>
    </div>
  );
}
