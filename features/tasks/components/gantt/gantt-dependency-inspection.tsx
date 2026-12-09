"use client";

import Link from "next/link";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TaskDependencyRead, TaskRead } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import { getGanttDependencyTiming } from "../../lib/gantt-dependency-warnings";
import { ganttDateLabel } from "../../lib/gantt-display";

export function GanttDependencyInspection({
  taskId,
  edges,
  tasks,
  selected,
  normallyVisible,
  detailHref,
  onDetail,
  onSelect,
  onLocate,
}: {
  taskId: number;
  edges: readonly TaskDependencyRead[];
  tasks: ReadonlyMap<number, TaskRead>;
  selected?: TaskDependencyRead;
  normallyVisible: ReadonlySet<number>;
  detailHref: string;
  onDetail: (href: string) => boolean;
  onSelect: (edge: TaskDependencyRead) => void;
  onLocate: (task: TaskRead, date?: string | null) => void;
}) {
  if (!edges.length)
    return <p className="text-xs text-muted-foreground">依存関係なし</p>;
  const predecessor = selected
    ? tasks.get(selected.predecessor_task_id)
    : undefined;
  const successor = selected
    ? tasks.get(selected.successor_task_id)
    : undefined;
  const timing = selected
    ? getGanttDependencyTiming(selected, predecessor, successor)
    : undefined;
  const condition =
    !predecessor || !successor
      ? "相手の行を取得できないため、判定できません。"
      : timing?.reason;
  return (
    <div className="space-y-2">
      <ul className="space-y-0.5">
        {edges.map((edge) => {
          const before = edge.successor_task_id === taskId;
          const other = tasks.get(
            before ? edge.predecessor_task_id : edge.successor_task_id,
          );
          const Icon = before ? ArrowUpIcon : ArrowDownIcon;
          return (
            <li key={edge.id}>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={selected?.id === edge.id}
                className={cn(
                  "w-full justify-start px-1.5",
                  selected?.id === edge.id && "bg-accent",
                )}
                title={other ? `${other.task_code} ${other.title}` : undefined}
                onClick={() => onSelect(edge)}
              >
                <Icon aria-hidden />
                <span className="shrink-0 text-xs">
                  {before ? "先行" : "後続"}
                </span>
                {other ? (
                  <>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {other.task_code}
                    </span>
                    <span className="min-w-0 truncate">{other.title}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    相手を取得できません
                  </span>
                )}
              </Button>
            </li>
          );
        })}
      </ul>
      {selected && (
        <div className="space-y-2 border-y py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {timing?.isLate ? (
              <TriangleAlertIcon
                className="size-3 text-destructive"
                aria-hidden
              />
            ) : null}
            <span className="font-medium">
              {selected.dependency_type === "finish_to_start"
                ? "終了から開始"
                : selected.dependency_type}
            </span>
            <span className="text-muted-foreground">
              ラグ {selected.lag_days}日
            </span>
          </div>
          <p>先行の終了予定 {ganttDateLabel(predecessor?.due_date)}</p>
          <p>後続の開始予定 {ganttDateLabel(successor?.start_date)}</p>
          {condition ? (
            <p className="text-muted-foreground">{condition}</p>
          ) : (
            <p>
              開始可能日 {ganttDateLabel(timing?.earliestStart)} ·{" "}
              {timing?.isLate ? "日程を確認" : "予定に問題なし"}
            </p>
          )}
          <div className="flex flex-wrap gap-1">
            {[
              {
                target: predecessor,
                date: predecessor?.due_date,
                label: "先行へ",
              },
              {
                target: successor,
                date: successor?.start_date,
                label: "後続へ",
              },
            ].map(
              ({ target, date, label }) =>
                target && (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onLocate(target, date)}
                  >
                    {normallyVisible.has(target.id)
                      ? label
                      : `${label}一時表示`}
                  </Button>
                ),
            )}
          </div>
        </div>
      )}
      <Link
        href={detailHref}
        prefetch={false}
        className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
        onNavigate={(event) => {
          if (onDetail(detailHref)) event.preventDefault();
        }}
      >
        詳細で依存関係を開く <ArrowRightIcon className="size-3" aria-hidden />
      </Link>
    </div>
  );
}
