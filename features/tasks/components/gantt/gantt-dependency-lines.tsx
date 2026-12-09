"use client";

import { memo, useId } from "react";
import type { TaskDependencyRead, TaskRead } from "@/lib/api/generated/model";
import { getInclusiveDays, type DateRange } from "../../lib/gantt-timeline";

const DAY = 86_400_000;

export const GanttDependencyLines = memo(function GanttDependencyLines({
  rows,
  width,
  height,
  range,
  tasks,
  edges,
  hiddenParentPlans,
  selectedTaskIds,
  focusedEdgeId,
  onInspect,
}: {
  rows: ReadonlyMap<number, { top: number; height: number }>;
  width: number;
  height: number;
  range: DateRange;
  tasks: ReadonlyMap<number, TaskRead>;
  edges: readonly TaskDependencyRead[];
  hiddenParentPlans?: ReadonlySet<number>;
  selectedTaskIds: ReadonlySet<number>;
  focusedEdgeId?: number;
  onInspect: (edge: TaskDependencyRead) => void;
}) {
  const arrow = useId();
  if (!height || !edges.length) return null;
  const dayWidth = width / getInclusiveDays(range);
  const position = (day: string, next = false) =>
    Math.round(
      ((Date.parse(day) - range.start.getTime()) / DAY + Number(next)) *
        dayWidth,
    );

  return (
    <svg
      className="pointer-events-none absolute inset-y-0 right-0 left-[var(--gantt-task-width)] z-[1] h-full overflow-hidden text-muted-foreground"
      style={{ width: "calc(100% - var(--gantt-task-width))" }}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-label="予定の依存線"
    >
      <defs>
        <marker
          id={arrow}
          markerWidth="5"
          markerHeight="5"
          refX="4"
          refY="2.5"
          orient="auto"
        >
          <path d="M0 0 5 2.5 0 5Z" fill="currentColor" />
        </marker>
      </defs>
      {edges.map((edge) => {
        const from = tasks.get(edge.predecessor_task_id);
        const to = tasks.get(edge.successor_task_id);
        const fromRow = rows.get(edge.predecessor_task_id);
        const toRow = rows.get(edge.successor_task_id);
        if (!from?.due_date || !to?.start_date || (!fromRow && !toRow))
          return null;
        const x1 = position(from.due_date, true);
        const x2 = position(to.start_date);
        const label = `${from.task_code} 終了 ${from.due_date} → ${to.task_code} 開始 ${to.start_date}`;
        const focused = focusedEdgeId === edge.id;
        const className = focused
          ? "group/dependency text-[var(--status-info-chart)]"
          : focusedEdgeId !== undefined
            ? "group/dependency text-muted-foreground/30 hover:text-foreground"
            : "group/dependency text-muted-foreground/65 hover:text-foreground";
        const clipX = (x: number) => Math.max(1, Math.min(width - 1, x));
        if (!fromRow || !toRow) {
          const row = fromRow ?? toRow!;
          return (
            <circle
              key={edge.id}
              data-gantt-dependency-hidden-endpoint={edge.id}
              cx={clipX(fromRow ? x1 : x2)}
              cy={row.top + row.height / 2}
              r="3"
              fill="var(--background)"
              stroke="currentColor"
              data-gantt-dependency-focused={focused || undefined}
              className={className + " pointer-events-auto cursor-pointer"}
              onClick={() => onInspect(edge)}
            >
              <title>{label}（相手の行は表示範囲外）</title>
            </circle>
          );
        }
        if ((x1 < 0 && x2 < 0) || (x1 > width && x2 > width)) return null;
        const y1 = Math.round(fromRow.top + fromRow.height / 2);
        const y2 = Math.round(toRow.top + toRow.height / 2);
        const center = Math.round((y1 + y2) / 2);
        const first = clipX(x1);
        const last = clipX(x2);
        const clipped = x1 !== first || x2 !== last;
        const fromOwn = hiddenParentPlans?.has(from.id);
        const toOwn = hiddenParentPlans?.has(to.id);
        const selected =
          selectedTaskIds.has(from.id) || selectedTaskIds.has(to.id);
        const path = `M${first},${y1} H${clipX(first + 5)} V${center} H${clipX(last - 6)} V${y2} H${last}`;
        return (
          <g
            key={edge.id}
            className={className}
            onClick={() => onInspect(edge)}
          >
            <title>
              {`${label}${fromOwn || toOwn ? "（親の自己予定）" : ""}${clipped ? "（表示期間外の端点あり）" : ""}`}
            </title>
            <path
              data-gantt-dependency={edge.id}
              d={path}
              fill="none"
              stroke="currentColor"
              data-gantt-dependency-focused={focused || undefined}
              strokeWidth={focused ? "3" : selected ? "2" : "1"}
              strokeDasharray={
                clipped || (!focused && (fromOwn || toOwn)) ? "3 2" : undefined
              }
              vectorEffect="non-scaling-stroke"
              markerEnd={`url(#${arrow})`}
              className="pointer-events-stroke cursor-pointer group-hover/dependency:stroke-2"
            />
            {(fromOwn || x1 !== first) && (
              <circle
                cx={first}
                cy={y1}
                r="2.5"
                fill="var(--background)"
                stroke="currentColor"
              />
            )}
            {(toOwn || x2 !== last) && (
              <circle
                cx={last}
                cy={y2}
                r="2.5"
                fill="var(--background)"
                stroke="currentColor"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
});
