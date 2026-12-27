"use client";

import {
  canCreateTask,
  canEditTodo,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";

import { useTodos } from "../hooks/use-todos";
import { TodoList } from "./todo-list";

// タスク詳細のToDo（作業前の確認事項など）。そのタスクに関連付いたToDoだけを出し、追加したToDoは関連付ける。
export function TaskTodosSection({
  projectId,
  taskId,
}: {
  projectId: number;
  taskId: number;
}) {
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canEdit = canEditTodo(currentProjectRole);
  const query = useTodos(projectId, {
    target_kind: "task",
    target_id: String(taskId),
  });
  const counts = query.data;
  return (
    <section className="space-y-2 border-t pt-4">
      <h2 className="text-sm font-semibold">
        ToDo
        {counts ? (
          <span className="ml-2 font-normal text-muted-foreground tabular-nums">
            完了 {counts.done_count} / {counts.open_count + counts.done_count}
          </span>
        ) : null}
      </h2>
      <TodoList
        projectId={projectId}
        query={query}
        canEdit={canEdit}
        canPromote={canEdit && canCreateTask(currentProjectRole)}
        link={{ kind: "task", id: String(taskId) }}
        label="このタスクのToDo"
        emptyMessage="このタスクのToDoはありません。"
      />
    </section>
  );
}
