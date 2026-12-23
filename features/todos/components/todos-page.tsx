"use client";

import { useId } from "react";

import { PageHeader } from "@/components/shared/layout/page-header";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  canCreateTask,
  canEditTodo,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";

import { useTodos } from "../hooks/use-todos";
import {
  parseTodoAssignee,
  parseTodoState,
  TODO_ASSIGNEES,
  TODO_STATES,
  todoProgress,
} from "../lib/todo";
import { TodoList } from "./todo-list";

export function TodosPage({ projectId }: { projectId: number }) {
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canEdit = canEditTodo(currentProjectRole);
  const [stateParam, setState] = useUrlFilterState("state", "all");
  const [assigneeParam, setAssignee] = useUrlFilterState("assignee", "me");
  const [hideDoneParam, setHideDone] = useUrlFilterState("hideDone", "");
  const state = parseTodoState(stateParam);
  const assignee = parseTodoAssignee(assigneeParam);
  const showDone = hideDoneParam !== "true";
  const hideDoneId = useId();
  // 「すべて」で完了済みを隠すときは未完了だけを取る。件数はAPIが状態に関係なく返す。
  const query = useTodos(projectId, {
    state: state === "all" && !showDone ? "open" : state,
    assignee,
  });
  const counts = query.data;
  const progress = counts
    ? todoProgress(counts.open_count, counts.done_count)
    : 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="ToDo"
        description="作業前の確認や回答の催促など、すぐ終わる作業を1行で管理します。"
      />
      {counts ? (
        <div className="grid gap-2 border-b pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span>
              完了{" "}
              <span className="font-semibold tabular-nums">
                {counts.done_count}
              </span>{" "}
              / {counts.open_count + counts.done_count}件
            </span>
            <span className="text-muted-foreground tabular-nums">
              {progress}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="ToDoの完了割合"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={state} onValueChange={(value) => setState(value)}>
          <TabsList
            aria-label="完了状態"
            variant="line"
            wrap
            className="justify-start [&>[role=tab]]:flex-none"
          >
            {TODO_STATES.map(({ value, label }) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap items-center gap-4">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="担当"
            value={assignee}
            onValueChange={(value) => value && setAssignee(value)}
          >
            {TODO_ASSIGNEES.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {state === "all" ? (
            <div className="flex items-center gap-2">
              <Checkbox
                id={hideDoneId}
                checked={showDone}
                onCheckedChange={(checked) =>
                  setHideDone(checked === true ? "" : "true")
                }
              />
              <Label htmlFor={hideDoneId}>完了済みを表示</Label>
            </div>
          ) : null}
        </div>
      </div>
      <TodoList
        projectId={projectId}
        query={query}
        canEdit={canEdit}
        canPromote={canEdit && canCreateTask(currentProjectRole)}
        label="ToDo一覧"
        emptyMessage={
          state === "done"
            ? "完了したToDoはありません。"
            : assignee === "me"
              ? "自分が担当のToDoはありません。"
              : "ToDoはありません。"
        }
      />
    </div>
  );
}
