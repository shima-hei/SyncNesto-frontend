"use client";

import { useEffect, useRef, useState } from "react";
import { TaskReturnReasonDialog } from "../components/shared/task-return-reason-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { TaskRead } from "@/lib/api/generated/model";
import { apiClient } from "@/lib/api/client";
import {
  useMoveTaskBoardsBoardIdTasksTaskIdMovePost,
  useUpdateTaskTasksTaskIdPatch,
} from "@/lib/api/generated/tasks/tasks";

import { TASK_MESSAGES } from "../constants/task-messages";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../lib/task-cache";

type TaskStatusUpdateOptions = {
  boardId?: number | null;
  sortOrder?: number;
  changeReason?: string;
  placement?: TaskBoardPlacement;
  onBegin?: () => void;
  onCommitted?: (task: TaskRead) => void;
};

export type TaskBoardPlacement = {
  anchorTaskId?: number;
  afterAnchor?: boolean;
};

export function useUpdateTaskStatus(projectId: number) {
  const [returnTask, setReturnTask] = useState<TaskRead | null>(null);
  const resolveReason = useRef<((reason: string | null) => void) | null>(null);
  const [lastReason, setLastReason] = useState<{
    taskId: number;
    value: string;
  } | null>(null);
  useEffect(
    () => () => {
      resolveReason.current?.(null);
    },
    [],
  );
  const queryClient = useQueryClient();
  const updateTaskMutation = useUpdateTaskTasksTaskIdPatch();
  const moveTaskMutation = useMoveTaskBoardsBoardIdTasksTaskIdMovePost();
  const placeTaskMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: {
        version: number;
        status: string;
        change_reason?: string;
        anchor_task_id?: number;
        after_anchor?: boolean;
      };
    }) =>
      apiClient<TaskRead>(
        `/projects/${projectId}/tasks/${id}/board-placement`,
        {
          method: "POST",
          body: JSON.stringify(data),
        },
      ),
  });

  const updateTaskStatus = async (
    task: TaskRead,
    status: string,
    options: TaskStatusUpdateOptions = {},
  ) => {
    let changeReason = options.changeReason?.trim();
    if (status === "returned" && task.status !== "returned" && !changeReason) {
      if (resolveReason.current) return task;
      const reason = await new Promise<string | null>((resolve) => {
        resolveReason.current = resolve;
        setReturnTask(task);
      });
      if (!reason) return task;
      changeReason = reason;
    }
    options.onBegin?.();
    let saved: TaskRead;
    try {
      const state = {
        version: task.version,
        status,
        ...(changeReason ? { change_reason: changeReason } : {}),
      };
      if (options.placement) {
        saved = await placeTaskMutation.mutateAsync({
          id: task.id,
          data: {
            ...state,
            anchor_task_id: options.placement.anchorTaskId,
            after_anchor: options.placement.afterAnchor,
          },
        });
      } else if (options.boardId) {
        saved = await moveTaskMutation.mutateAsync({
          boardId: options.boardId,
          taskId: task.id,
          data: {
            ...state,
            sort_order: options.sortOrder ?? task.sort_order ?? 0,
          },
        });
      } else {
        saved = await updateTaskMutation.mutateAsync({
          taskId: task.id,
          data: {
            ...state,
            ...(status === "done" ? { progress_percent: 100 } : {}),
          },
        });
      }
    } catch (error) {
      if (!options.onBegin) toast.error(TASK_MESSAGES.task.statusUpdateError);
      throw error;
    }
    setTaskDetailCache(queryClient, saved.id, saved);
    options.onCommitted?.(saved);
    // 工程一覧は所属件数・予定期間・完了件数を集計する。
    const phaseSummaryChanged =
      (task.phase_id != null || saved.phase_id != null) &&
      (task.phase_id !== saved.phase_id ||
        task.start_date !== saved.start_date ||
        task.due_date !== saved.due_date ||
        (task.status === "done") !== (saved.status === "done"));
    await invalidateTaskProjectSurfaces(queryClient, projectId, {
      includeBoard: !options.onCommitted,
      includePhaseList: !options.onCommitted || phaseSummaryChanged,
    });
    if (!options.onCommitted)
      toast.success(TASK_MESSAGES.task.statusUpdateSuccess);
    return saved;
  };

  return {
    updateTaskStatus,
    isAwaitingReason: Boolean(returnTask),
    returnDialog: returnTask ? (
      <TaskReturnReasonDialog
        title={returnTask.title}
        initialReason={
          lastReason?.taskId === returnTask.id ? lastReason.value : ""
        }
        onDone={(reason: string | null) => {
          if (reason) setLastReason({ taskId: returnTask.id, value: reason });
          const resolve = resolveReason.current;
          resolveReason.current = null;
          setReturnTask(null);
          resolve?.(reason);
        }}
      />
    ) : null,
    isPending:
      Boolean(returnTask) ||
      updateTaskMutation.isPending ||
      moveTaskMutation.isPending ||
      placeTaskMutation.isPending,
  };
}
