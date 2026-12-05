"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { getConflictCurrent } from "@/lib/api/conflict";
import type { TaskRead, TaskUpdate } from "@/lib/api/generated/model";
import {
  readTaskTasksTaskIdGet,
  useUpdateTaskTasksTaskIdPatch,
} from "@/lib/api/generated/tasks/tasks";

import { TASK_MESSAGES } from "../constants/task-messages";
import {
  invalidateTaskProjectSurfaces,
  invalidateTaskChangeLogs,
  setTaskDetailCache,
} from "../lib/task-cache";
import { isTaskUpdateReflected, toTaskUpdate } from "../lib/task-mappers";
import type { TaskFormValues } from "../types/task-form";

export function useUpdateTask(
  projectId: number,
  taskId: number,
  { reconcileUnknown = false, notify = true } = {},
) {
  const queryClient = useQueryClient();
  const [conflictCurrent, setConflictCurrent] = useState<TaskRead | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<{
    data: TaskUpdate;
    onSaved?: () => void;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const checking = useRef(false);
  const updateTaskMutation = useUpdateTaskTasksTaskIdPatch();

  const completeSave = async (task: TaskRead, onSaved?: () => void) => {
    // 新versionを表示する前に、成功したフォームの下書きを完了する。
    onSaved?.();
    setConflictCurrent(null);
    setTaskDetailCache(queryClient, taskId, task);
    await Promise.all([
      invalidateTaskProjectSurfaces(queryClient, projectId),
      invalidateTaskChangeLogs(queryClient, taskId),
    ]);
  };

  const saveTask = async (data: TaskUpdate, onSaved?: () => void) => {
    if (unconfirmed) throw new Error("保存結果を確認してください。");
    setIsSaving(true);
    let task: TaskRead;
    try {
      task = await updateTaskMutation.mutateAsync({
        taskId,
        data,
      });
    } catch (error) {
      const current = getConflictCurrent<TaskRead>(error);
      const failure = mutationFailure(error);
      if (
        current?.id === taskId &&
        current.project_id === projectId &&
        Number.isSafeInteger(current.version)
      ) {
        setConflictCurrent(current);
        if (notify) toast.error(TASK_MESSAGES.conflict);
      } else if (reconcileUnknown && failure !== "error") {
        setConflictCurrent(null);
        setUnconfirmed({ data, onSaved });
      } else if (notify) {
        toast.error(TASK_MESSAGES.task.updateError);
      }
      setIsSaving(false);
      throw error;
    }
    try {
      await completeSave(task, onSaved);
      if (notify) toast.success(TASK_MESSAGES.task.updateSuccess);
      return task;
    } finally {
      setIsSaving(false);
    }
  };

  const readSaveResult = async (data: TaskUpdate) => {
    const latest = await readTaskTasksTaskIdGet(taskId);
    if (
      latest.id !== taskId ||
      latest.project_id !== projectId ||
      !Number.isSafeInteger(latest.version) ||
      latest.version < data.version
    ) {
      throw new Error("現在のタスクを確認できませんでした。");
    }
    return { latest, reflected: isTaskUpdateReflected(data, latest) };
  };

  const reconcileSave = async () => {
    if (!unconfirmed || checking.current) return;
    checking.current = true;
    setIsChecking(true);
    try {
      const { latest, reflected } = await readSaveResult(unconfirmed.data);
      setUnconfirmed(null);
      updateTaskMutation.reset();
      if (reflected) {
        await completeSave(latest, unconfirmed.onSaved);
        toast.info("現在のタスクに入力した値が反映されています。");
      } else if (latest.version > unconfirmed.data.version) {
        setConflictCurrent(latest);
      } else {
        toast.info(
          "現在のタスクに保存した変更を確認できません。入力を保持しています。",
        );
      }
    } catch {
      toast.error("現在のタスクを確認できませんでした。入力を保持しています。");
    } finally {
      checking.current = false;
      setIsChecking(false);
    }
  };

  const updateTask = (
    values: TaskFormValues,
    version: number,
    currentTask?: TaskRead,
    onSaved?: () => void,
  ) => saveTask(toTaskUpdate(values, version, currentTask), onSaved);

  const updateTaskDescription = (description: string, version: number) =>
    saveTask({ description, version });

  const reconcileTaskDescription = async (
    description: string,
    version: number,
  ) => {
    const result = await readSaveResult({ description, version });
    if (result.reflected) await completeSave(result.latest);
    else setTaskDetailCache(queryClient, taskId, result.latest);
    return result;
  };

  const resetConflict = () => {
    setConflictCurrent(null);
  };

  return {
    updateTask,
    updateTaskDescription,
    reconcileTaskDescription,
    conflictCurrent,
    resetConflict,
    isConflict: Boolean(conflictCurrent),
    isPending: isSaving || updateTaskMutation.isPending,
    error: updateTaskMutation.error,
    needsSaveConfirmation: Boolean(unconfirmed),
    isChecking,
    reconcileSave,
  };
}
