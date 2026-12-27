"use client";

import { useRef } from "react";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { useUnverifiedCreation } from "@/hooks/use-unverified-creation";
import { createDraftScope } from "@/lib/draft/draft-key";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { toast } from "sonner";

import type { TaskRead } from "@/lib/api/generated/model";
import { useCreateTaskProjectsProjectIdTasksPost } from "@/lib/api/generated/tasks/tasks";

import { TASK_MESSAGES } from "../constants/task-messages";
import { invalidateTaskProjectSurfaces } from "../lib/task-cache";
import { toTaskDuplicateCreate } from "../lib/task-mappers";

export function useDuplicateTask(projectId: number, sourceId?: number) {
  const { user } = useAuth();
  const busy = useRef(false);
  const check = useUnverifiedCreation(
    user?.id,
    sourceId
      ? createDraftScope("tasks", "duplicate", "create", projectId, sourceId)
      : undefined,
  );
  const queryClient = useQueryClient();
  const duplicateMutation = useCreateTaskProjectsProjectIdTasksPost({
    mutation: {
      retry: false,
      onSuccess: async () => {
        await invalidateTaskProjectSurfaces(queryClient, projectId);
        toast.success(TASK_MESSAGES.task.duplicateSuccess);
      },
      onError: (err, variables) => {
        if (sourceId && mutationFailure(err) === "unknown") {
          check.record(variables.data.title);
          return;
        }
        toast.error(TASK_MESSAGES.task.duplicateError);
      },
    },
  });

  const duplicateTask = async (task: TaskRead) => {
    if (
      busy.current ||
      check.title ||
      task.project_id !== projectId ||
      (sourceId && task.id !== sourceId)
    )
      return;
    busy.current = true;
    try {
      return await duplicateMutation.mutateAsync({
        projectId,
        data: toTaskDuplicateCreate(task, user?.id),
      });
    } finally {
      busy.current = false;
    }
  };

  return {
    duplicateTask,
    check,
    isPending: duplicateMutation.isPending,
  };
}
