"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/providers/auth-provider";

import { LoadingState } from "@/components/shared/feedback/loading-state";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { GanttResponse, TaskRead } from "@/lib/api/generated/model";

import { getGanttDependencyWarnings } from "../../lib/gantt-dependency-warnings";
import { TaskParentSelectField } from "../forms/task-parent-select-field";
import { TaskDependenciesSection } from "../sections/task-dependencies-section";
import { GanttAssumptions } from "./gantt-assumptions";

export function GanttDependenciesView({
  projectId,
  gantt,
  isLoading,
  hasError,
  onRetry,
  canUpdate,
  onLocate,
}: {
  projectId: number;
  gantt: GanttResponse | null;
  isLoading: boolean;
  hasError: boolean;
  onRetry: () => void;
  canUpdate: boolean;
  onLocate: (taskId: number) => void;
}) {
  const [filter, setFilter] = useState("");
  const [warningsOnly, setWarningsOnly] = useState(false);
  const [selectedTask, selectTask] = useState("");
  const internal = useAuth().user?.user_type === "internal";
  if (hasError)
    return <DataLoadError resourceName="依存関係" onRetry={onRetry} />;
  if (isLoading || !gantt)
    return <LoadingState message="依存関係を取得しています。" />;

  const tasks = new Map(gantt.tasks.map((task) => [task.id, task]));
  const warnings = getGanttDependencyWarnings(
    tasks.values(),
    gantt.dependencies,
  );
  const query = filter.trim().toLocaleLowerCase();
  const rows = gantt.dependencies.flatMap((edge) => {
    const from = tasks.get(edge.predecessor_task_id);
    const to = tasks.get(edge.successor_task_id);
    if (!from || !to) return [];
    const warning = warnings.get(to.id)?.find((item) => item.id === edge.id);
    const text = [from.task_code, from.title, to.task_code, to.title]
      .join(" ")
      .toLocaleLowerCase();
    if ((warningsOnly && !warning) || (query && !text.includes(query)))
      return [];
    return [{ edge, from, to, warning }];
  });

  return (
    <section className="space-y-2" aria-label="前提・依存">
      {internal && (
        <GanttAssumptions
          projectId={projectId}
          tasks={gantt.tasks}
          canUpdate={canUpdate}
          onLocate={onLocate}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">タスク間の依存</h2>
        <Input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          aria-label="依存するタスクを検索"
          placeholder="タスク名・コードを検索"
          className="h-8 w-56"
        />
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={warningsOnly}
            onChange={(event) => setWarningsOnly(event.target.checked)}
          />
          予定の警告のみ
        </label>
        {canUpdate && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => selectTask("pick")}
          >
            依存関係を編集
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              {["依存元", "影響タスク", "予定開始", "ラグ", "状態", "操作"].map(
                (title) => (
                  <th key={title} scope="col" className="px-3 py-2">
                    {title}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ edge, from, to, warning }) => (
              <tr key={edge.id}>
                <td className="px-3 py-2">
                  <TaskLink task={from} />
                </td>
                <td className="px-3 py-2">
                  <TaskLink task={to} />
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {to.start_date ?? "未設定"}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {edge.lag_days ?? 0}日
                </td>
                <td className="px-3 py-2">
                  {warning ? (
                    <span className="text-destructive">
                      開始は {warning.earliestStart} 以降
                    </span>
                  ) : (
                    "終了→開始"
                  )}
                </td>
                <td className="space-x-1 px-3 py-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onLocate(to.id)}
                  >
                    ガントで表示
                  </Button>
                  {canUpdate && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => selectTask(String(to.id))}
                    >
                      詳細・編集
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-5 text-muted-foreground">
                  {filter || warningsOnly
                    ? "条件に一致する依存関係はありません。"
                    : "依存関係はまだありません。"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Sheet
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) selectTask("");
        }}
      >
        <InspectorSheetContent
          preference={`gantt-dependencies:${projectId}`}
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>タスクの依存関係</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 overflow-auto p-4">
            <TaskParentSelectField
              projectId={projectId}
              label="対象タスク"
              placeholder="対象タスクを選択"
              value={selectedTask === "pick" ? "" : selectedTask}
              onChange={(next) => selectTask(next || "pick")}
            />
            {selectedTask !== "pick" && tasks.has(Number(selectedTask)) && (
              <TaskDependenciesSection
                key={selectedTask}
                projectId={projectId}
                taskId={Number(selectedTask)}
                canUpdate={canUpdate}
              />
            )}
          </div>
        </InspectorSheetContent>
      </Sheet>
    </section>
  );
}

function TaskLink({ task }: { task: TaskRead }) {
  return (
    <Link
      href={`/projects/joined/${task.project_id}/tasks/${task.id}`}
      prefetch={false}
      className="rounded-sm text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {task.task_code} {task.title}
    </Link>
  );
}
