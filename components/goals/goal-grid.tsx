"use client";

import { useLocale } from "next-intl";
import type { GoalDetail, GoalSlot } from "@/types/goals";
import { sortSlotsForDisplay } from "@/lib/goals/display-order";
import { GoalSlotCell } from "@/components/goals/goal-slot-cell";

interface GoalGridProps {
  goal: GoalDetail;
  onPickEmpty?: (slot: GoalSlot) => void;
  onEdit?: (slot: GoalSlot) => void;
  /** Cellule ajoutée en fin de grille (« Ajouter une case »). */
  trailing?: React.ReactNode;
}

const GRID = "grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8";

/** Champions : un bloc par championnat ; FIFA : par confédération ; club et libre : une seule grille. */
export function GoalGrid({ goal, onPickEmpty, onEdit, trailing }: GoalGridProps) {
  const locale = useLocale();
  const slotsOf = (group: string) => sortSlotsForDisplay(goal.kind, goal.slots.filter((s) => s.group === group), locale);
  const cell = (s: GoalSlot) => <GoalSlotCell key={s.key} slot={s} onPickEmpty={onPickEmpty} onEdit={onEdit} />;

  if (goal.groups.length === 0) {
    return (
      <div className={GRID}>
        {goal.slots.map(cell)}
        {trailing}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {goal.groups.map((group) => (
        <section key={group.id} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
            <h2 className="font-semibold">{group.label}</h2>
            <span className="text-sm tabular-nums text-muted-foreground">
              {group.filled}/{group.total}
            </span>
          </div>
          <div className={GRID}>{slotsOf(group.id).map(cell)}</div>
        </section>
      ))}
    </div>
  );
}
