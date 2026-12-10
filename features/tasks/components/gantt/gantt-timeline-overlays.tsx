import type { MilestoneRead } from "@/lib/api/generated/model";
import { formatDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import { getMilestoneStatusLabel } from "../../constants/task-options";
import {
  type DateRange,
  getDateColumnStyle,
  getMilestoneLeft,
  getTodayLeft,
  getWeekendBands,
} from "../../lib/gantt-timeline";

export function GanttMilestoneMarker({
  milestone,
  range,
  showLabel,
  canUpdate,
  onSelect,
}: {
  milestone: MilestoneRead;
  range: DateRange;
  showLabel: boolean;
  canUpdate: boolean;
  onSelect: (milestone: MilestoneRead) => void;
}) {
  const left = getMilestoneLeft(milestone, range);
  const title = getMilestoneTitle(milestone);

  return (
    <button
      type="button"
      className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
      style={{ left }}
      title={title}
      aria-label={title}
      disabled={!canUpdate}
      onClick={() => onSelect(milestone)}
    >
      <span
        className={cn(
          "size-3 rotate-45 rounded-[2px]",
          getMilestoneMarkerClassName(milestone.status),
        )}
      />
      {showLabel ? (
        <span className="max-w-28 truncate text-xs text-muted-foreground">
          {milestone.title}
        </span>
      ) : null}
    </button>
  );
}

export function GanttMilestoneHeaderMarkers({
  milestones,
  range,
  canUpdate,
  onSelect,
}: {
  milestones: MilestoneRead[];
  range: DateRange;
  canUpdate: boolean;
  onSelect: (milestone: MilestoneRead) => void;
}) {
  const byDate = new Map<string, MilestoneRead[]>();
  for (const milestone of milestones) {
    const items = byDate.get(milestone.target_date) ?? [];
    items.push(milestone);
    byDate.set(milestone.target_date, items);
  }
  const laneCount = Math.min(
    3,
    Math.max(1, ...Array.from(byDate.values(), (items) => items.length)),
  );
  return (
    <div
      className="relative border-t bg-background/60"
      aria-label="マイルストーン"
      style={{ height: laneCount * 22 + 2 }}
    >
      {Array.from(byDate, ([date, items]) => (
        <div
          key={date}
          className="absolute top-0.5 grid gap-0.5"
          style={{ left: getMilestoneLeft(items[0], range) }}
        >
          {items.slice(0, items.length > 3 ? 2 : 3).map((milestone) => (
            <button
              key={milestone.id}
              type="button"
              className="flex h-5 max-w-28 items-center gap-1 overflow-hidden rounded-sm bg-muted px-1 text-[10px] text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              title={getMilestoneTitle(milestone)}
              aria-label={getMilestoneTitle(milestone)}
              disabled={!canUpdate}
              onClick={() => onSelect(milestone)}
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rotate-45",
                  getMilestoneMarkerClassName(milestone.status),
                )}
              />
              <span className="truncate">{milestone.title}</span>
            </button>
          ))}
          {items.length > 3 && (
            <details className="relative z-20 text-[10px] text-foreground">
              <summary className="cursor-pointer rounded-sm bg-muted px-1 py-0.5">
                +{items.length - 2} 件
              </summary>
              <div className="absolute min-w-36 space-y-1 rounded-md border bg-popover p-1 shadow-md">
                {items.slice(2).map((milestone) => (
                  <button
                    key={milestone.id}
                    type="button"
                    className="block w-full rounded-sm p-1 text-left hover:bg-accent"
                    disabled={!canUpdate}
                    onClick={() => onSelect(milestone)}
                  >
                    {milestone.title}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

export function GanttMilestoneLines({
  milestones,
  range,
}: {
  milestones: MilestoneRead[];
  range: DateRange;
}) {
  return (
    <>
      {milestones.map((milestone) => (
        <div
          key={milestone.id}
          className={cn(
            "pointer-events-none absolute top-0 bottom-0 w-px opacity-35",
            getMilestoneLineClassName(milestone.status),
          )}
          style={{ left: getMilestoneLeft(milestone, range) }}
          title={getMilestoneTitle(milestone)}
        />
      ))}
    </>
  );
}

export function TodayLine({ range }: { range: DateRange }) {
  const todayLeft = getTodayLeft(range);

  if (!todayLeft) {
    return null;
  }

  return (
    <div
      className="absolute top-2 bottom-2 w-px bg-destructive"
      style={{ left: todayLeft }}
      title="今日"
    />
  );
}

export function DropDateHighlight({
  date,
  range,
}: {
  date?: string | null;
  range: DateRange;
}) {
  if (!date) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0 border-x border-primary/30 bg-primary/10"
      style={getDateColumnStyle(date, range)}
      title={`追加日: ${formatDate(date)}`}
    />
  );
}

export function WeekendBands({ range }: { range: DateRange }) {
  const bands = getWeekendBands(range);

  return (
    <>
      {bands.map((band) => (
        <div
          key={band.key}
          className="absolute top-0 bottom-0 bg-muted/40"
          style={{ left: band.left, width: band.width }}
          title="土日"
        />
      ))}
    </>
  );
}

const getMilestoneTitle = (milestone: MilestoneRead) => {
  return `${milestone.title} / ${formatDate(milestone.target_date)} / ${getMilestoneStatusLabel(milestone.status)}`;
};

const getMilestoneMarkerClassName = (status?: string | null) => {
  return cn(
    "bg-[var(--status-warning-fg)]",
    status === "achieved" && "bg-[var(--status-success-fg)]",
    status === "missed" && "bg-[var(--status-danger-fg)]",
    status === "cancelled" && "bg-[var(--status-neutral-fg)]",
  );
};

const getMilestoneLineClassName = (status?: string | null) => {
  return cn(
    "bg-[var(--status-warning-border)]",
    status === "achieved" && "bg-[var(--status-success-border)]",
    status === "missed" && "bg-[var(--status-danger-border)]",
    status === "cancelled" && "bg-[var(--status-neutral-border)]",
  );
};
