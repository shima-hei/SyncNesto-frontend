"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "@/features/tasks/lib/task-cache";
import { refreshTodos } from "@/features/todos/hooks/use-todos";
import { ApiError } from "@/lib/api/error";
import {
  readTaskTasksTaskIdGet as readTask,
  updateTaskTasksTaskIdPatch as updateTask,
} from "@/lib/api/generated/tasks/tasks";
import { updateTodoProjectsProjectIdTodosTodoIdPatch as updateTodo } from "@/lib/api/generated/todos/todos";
import type { TaskUpdate } from "@/lib/api/generated/model";

import type { WorkItem } from "../lib/my-work";

export function failureMessage(error: unknown) {
  const state = mutationFailure(error);
  if (state === "conflict")
    return "ほかの更新と競合しました。最新の内容を読み込みました。";
  if (state === "error" && error instanceof ApiError) return error.message;
  return "保存できたか確認できませんでした。最新の内容を読み込みました。";
}

// タスクとToDoの完了・期限を、詳細画面と同じAPIで更新する。
// 同じ作業の二重送信を防ぎ、完了は直後に取り消せるようにする。
export function useWorkActions(onSettled: () => void) {
  const cache = useQueryClient();
  const sending = useRef(new Set<string>());
  const [pendingKeys, setPendingKeys] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = async (item: WorkItem) => {
    if (item.editable?.type === "todo")
      await refreshTodos(cache, item.projectId);
    else
      await invalidateTaskProjectSurfaces(cache, item.projectId, {
        includeBoard: true,
      });
  };

  const saveTask = async (id: number, data: TaskUpdate) => {
    const saved = await updateTask(id, data);
    setTaskDetailCache(cache, saved.id, saved);
    return saved;
  };

  // 完了にして、元に戻す処理を返す。
  const markDone = async (
    projectId: number,
    { type, id, version }: NonNullable<WorkItem["editable"]>,
  ) => {
    if (type === "todo") {
      const saved = await updateTodo(projectId, id, { version, is_done: true });
      return () =>
        updateTodo(projectId, id, { version: saved.version, is_done: false });
    }
    // 完了にすると進捗と実績終了日も変わるため、戻すための値を先に控える。
    // 一覧の表示後に他の人が更新していれば、版の確認で保存されない。
    const before = await readTask(id);
    const saved = await saveTask(id, {
      version,
      status: "done",
      progress_percent: 100,
    });
    return () =>
      saveTask(id, {
        version: saved.version,
        status: before.status,
        progress_percent: before.progress_percent,
        actual_start_date: before.actual_start_date,
        actual_end_date: before.actual_end_date,
        ...(before.status === "returned"
          ? { change_reason: "完了の取り消し" }
          : {}),
      });
  };

  const run = async (item: WorkItem, action: string, save: () => unknown) => {
    if (!item.editable || sending.current.has(item.key)) return false;
    sending.current.add(item.key);
    setPendingKeys([...sending.current]);
    setError(null);
    try {
      await save();
      await refresh(item);
      return true;
    } catch (failure) {
      await refresh(item);
      setError(
        `「${item.title}」${action}できませんでした。${failureMessage(failure)}`,
      );
      return false;
    } finally {
      sending.current.delete(item.key);
      setPendingKeys([...sending.current]);
    }
  };

  const complete = async (item: WorkItem) => {
    const saved = await run(item, "を完了に", async () => {
      const undo = await markDone(item.projectId, item.editable!);
      toast.success(`「${item.title}」を完了にしました`, {
        action: {
          label: "元に戻す",
          onClick: () => {
            undo()
              .catch((failure: unknown) => {
                toast.error(`元に戻せませんでした。${failureMessage(failure)}`);
              })
              .finally(() => void refresh(item));
          },
        },
      });
    });
    if (saved) onSettled();
  };

  const setDueDate = (item: WorkItem, dueDate: string) =>
    run(item, "の期限を保存", async () => {
      const { type, id, version } = item.editable!;
      const data = { version, due_date: dueDate };
      if (type === "todo") await updateTodo(item.projectId, id, data);
      else await saveTask(id, data);
      toast.success(`「${item.title}」の期限を決めました`);
    });

  return { complete, setDueDate, pendingKeys, error };
}

export type WorkActions = ReturnType<typeof useWorkActions>;
