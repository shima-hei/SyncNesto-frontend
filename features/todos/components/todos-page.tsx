"use client";

import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/shared/layout/page-header";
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
  const state = parseTodoState(stateParam);
  const assignee = parseTodoAssignee(assigneeParam);
  const [target, setTarget] = useUrlFilterState<number | null>("todo", null);
  // 件数はAPIが状態に関係なく返す。
  const query = useTodos(projectId, { state, assignee });
  const listed =
    target !== null &&
    Boolean(query.data?.items.some((todo) => todo.id === target));
  // 一度表示した後に削除したときは、見つからないとは案内しない。
  const [found, setFound] = useState<number | null>(null);
  if (listed && found !== target) setFound(target);
  const missing =
    target !== null &&
    !listed &&
    found !== target &&
    query.isSuccess &&
    !query.isPlaceholderData;

  // 指定されたToDoへ一度だけ移動する。読み直しのたびには動かさない。
  const shown = useRef<number | null>(null);
  useEffect(() => {
    if (!listed || shown.current === target) return;
    shown.current = target;
    const row = document.getElementById(`todo-${target}`);
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  }, [listed, target]);

  const changeFilter = (apply: () => void) => {
    setTarget(null);
    apply();
  };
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
        <Tabs
          value={state}
          onValueChange={(value) => changeFilter(() => setState(value))}
        >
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
            onValueChange={(value) =>
              value && changeFilter(() => setAssignee(value))
            }
          >
            {TODO_ASSIGNEES.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
      {missing ? (
        <p role="status" className="text-sm text-muted-foreground">
          開こうとしたToDoは、この一覧にありません。担当が変わったか、削除された可能性があります。
        </p>
      ) : null}
      <TodoList
        projectId={projectId}
        highlightId={target}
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
