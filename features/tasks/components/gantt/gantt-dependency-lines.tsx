"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { TaskDependencyRead, TaskRead } from "@/lib/api/generated/model";
import { getInclusiveDays, type DateRange } from "../../lib/gantt-timeline";

const DAY = 86_400_000;

export function GanttDependencyLines({
  rows,
  width,
  range,
  tasks,
  edges,
}: {
  rows: number[];
  width: number;
  range: DateRange;
  tasks: ReadonlyMap<number, TaskRead>;
  edges: TaskDependencyRead[];
}) {
  const arrow = useId();
  const overlay = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<{ id: number; path: string }[]>([]);
  useLayoutEffect(() => {
    const body = overlay.current?.parentElement;
    if (!body || edges.length === 0) return;
    const visible = new Set(rows);
    const dayWidth = width / getInclusiveDays(range);
    const position = (day: string) =>
      ((new Date(day).getTime() - range.start.getTime()) / DAY) * dayWidth;
    const measure = () => {
      const bounds = body.getBoundingClientRect();
      const timelines = new Map(
        Array.from(
          body.querySelectorAll<HTMLElement>("[data-gantt-timeline]"),
          (timeline) => [Number(timeline.dataset.ganttTimeline), timeline],
        ),
      );
      const ordinate = new Map<number, number>();
      const y = (id: number) => {
        if (!ordinate.has(id)) {
          const rect = timelines.get(id)?.getBoundingClientRect();
          if (rect)
            ordinate.set(
              id,
              Math.round(rect.top + rect.height / 2 - bounds.top),
            );
        }
        return ordinate.get(id);
      };
      const next = edges.flatMap((edge) => {
        const start = tasks.get(edge.successor_task_id)?.start_date;
        const end = tasks.get(edge.predecessor_task_id)?.due_date;
        if (
          !start ||
          !end ||
          !visible.has(edge.predecessor_task_id) ||
          !visible.has(edge.successor_task_id)
        )
          return [];
        const x1 = Math.round(position(end) + dayWidth);
        const x2 = Math.round(position(start));
        if (x1 < 0 || x1 > width || x2 < 0 || x2 > width) return [];
        const y1 = y(edge.predecessor_task_id);
        const y2 = y(edge.successor_task_id);
        if (y1 === undefined || y2 === undefined) return [];
        const bend = Math.round((y1 + y2) / 2);
        const path = `M${x1},${y1} H${x1 + 5} V${bend} H${Math.max(0, x2 - 6)} V${y2} H${x2}`;
        return [{ id: edge.id, path }];
      });
      setPaths((previous) =>
        previous.length === next.length &&
        previous.every(
          (item, i) => item.id === next[i].id && item.path === next[i].path,
        )
          ? previous
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, [edges, rows, range, tasks, width]);
  return (
    <svg
      ref={overlay}
      className="pointer-events-none absolute inset-y-0 right-0 z-[1] h-full overflow-hidden text-muted-foreground"
      style={{ width }}
      aria-hidden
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
      {edges.length > 0 &&
        paths.map(({ id, path }) => (
          <path
            key={id}
            data-gantt-dependency={id}
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            markerEnd={`url(#${arrow})`}
          />
        ))}
    </svg>
  );
}
