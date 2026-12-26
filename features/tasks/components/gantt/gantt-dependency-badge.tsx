"use client";

import { TriangleAlertIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { GanttDependencyWarning } from "../../lib/gantt-dependency-warnings";

export function GanttDependencyBadge({
  taskLabel,
  warnings,
  onInspect,
}: {
  taskLabel: string;
  warnings: readonly GanttDependencyWarning[];
  onInspect: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <Badge
      asChild
      variant="outline"
      className="shrink-0 cursor-pointer border-amber-300 bg-amber-50 px-1 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
    >
      <button
        type="button"
        data-gantt-dependency-trigger={taskLabel}
        aria-label={`${taskLabel}の依存警告 ${warnings.length}件`}
        title={`依存警告 ${warnings.length}件`}
        onClick={(event) => onInspect(event.currentTarget)}
      >
        <TriangleAlertIcon aria-hidden />
      </button>
    </Badge>
  );
}
