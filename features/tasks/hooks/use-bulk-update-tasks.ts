"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { TaskRead } from "@/lib/api/generated/model";
import { updateTaskTasksTaskIdPatch as updateTask } from "@/lib/api/generated/tasks/tasks";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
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
const maxBulkTasks = 100;

type BulkResponse = {
  saved: TaskRead[];
  failed: { id: number }[];
};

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
      const changeReason = values.changeReason?.trim();
      const acceptTask = (task: TaskRead) => {
        setTaskDetailCache(queryClient, task.id, task);
        result.saved.push(task.id);
      };
      const recordFailure = (error: unknown, ids: number[]) => {
        (mutationFailure(error) === "unknown"
          ? result.unknown
          : result.failed
        ).push(...ids);
      };
      async function updateIndividually(batch: TaskRead[]) {
        let next = 0;
        async function worker() {
          for (let task = batch[next++]; task; task = batch[next++]) {
            try {
              acceptTask(
                await updateTask(task.id, {
                  ...fields,
                  change_reason:
                    fields.status === "returned" && task.status !== "returned"
                      ? changeReason
                      : undefined,
                  version: task.version,
                }),
              );
            } catch (error) {
              recordFailure(error, [task.id]);
            }
          }
        }
        await Promise.all(
          Array.from(
            { length: Math.min(concurrentUpdates, batch.length) },
            worker,
          ),
        );
      }
      for (let offset = 0; offset < rows.length; offset += maxBulkTasks) {
        const batch = rows.slice(offset, offset + maxBulkTasks);
        try {
          const response = await apiClient<BulkResponse>(
            `/projects/${projectId}/tasks/bulk`,
            {
              method: "PATCH",
              body: JSON.stringify({
                tasks: batch.map(({ id, version }) => ({ id, version })),
                changes: {
                  ...fields,
                  change_reason:
                    fields.status === "returned" ? changeReason : undefined,
                },
              }),
            },
          );
          const savedById = new Map(
            response.saved.map((task) => [task.id, task]),
          );
          const failedIds = new Set(response.failed.map(({ id }) => id));
          for (const task of batch) {
            const saved = savedById.get(task.id);
            if (saved) acceptTask(saved);
            else if (failedIds.has(task.id)) result.failed.push(task.id);
            else result.unknown.push(task.id);
          }
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.status === 404 &&
            !error.code
          ) {
            await updateIndividually(batch);
          } else {
            recordFailure(
              error,
              batch.map(({ id }) => id),
            );
          }
        }
      }
      await invalidateTaskProjectSurfaces(queryClient, projectId);
      return result;
    } finally {
      lock.current = false;
      setPending(false);
    }
  };
  return { bulkUpdateTasks, isPending };
}
