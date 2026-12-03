"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { TaskRead } from "@/lib/api/generated/model";
import { updateTaskTasksTaskIdPatch as updateTask } from "@/lib/api/generated/tasks/tasks";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../lib/task-cache";

export type TaskBulkUpdateValues = {
  status?: string;
  assigneeId?: string;
  dueDate?: string;
  changeReason?: string;
};

export type TaskBulkResult = {
  saved: number[];
  failed: number[];
  unknown: number[];
};
const concurrentUpdates = 4;

export function useBulkUpdateTasks(projectId: number) {
  const queryClient = useQueryClient();
  const lock = useRef(false);
  const [isPending, setPending] = useState(false);

  const bulkUpdateTasks = async (
    tasks: TaskRead[],
    values: TaskBulkUpdateValues,
  ) => {
    if (lock.current || tasks.length === 0) return;
    lock.current = true;
    setPending(true);
    const result: TaskBulkResult = { saved: [], failed: [], unknown: [] };
    try {
      const rows = [...new Map(tasks.map((task) => [task.id, task])).values()];
      const fields = {
        status: values.status || undefined,
        assignee_id: values.assigneeId ? Number(values.assigneeId) : undefined,
        due_date: values.dueDate || undefined,
      };
      let next = 0;
      async function worker() {
        for (let task = rows[next++]; task; task = rows[next++]) {
          try {
            const saved = await updateTask(task.id, {
              ...fields,
              change_reason:
                fields.status === "returned" && task.status !== "returned"
                  ? values.changeReason?.trim()
                  : undefined,
              version: task.version,
            });
            setTaskDetailCache(queryClient, saved.id, saved);
            result.saved.push(task.id);
          } catch (error) {
            (mutationFailure(error) === "unknown"
              ? result.unknown
              : result.failed
            ).push(task.id);
          }
        }
      }
      await Promise.all(
        Array.from(
          { length: Math.min(concurrentUpdates, rows.length) },
          worker,
        ),
      );
      await invalidateTaskProjectSurfaces(queryClient, projectId);
      return result;
    } finally {
      lock.current = false;
      setPending(false);
    }
  };
  return { bulkUpdateTasks, isPending };
}
