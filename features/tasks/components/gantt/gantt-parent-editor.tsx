"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type { TaskRead } from "@/lib/api/generated/model";
import { updateTaskTasksTaskIdPatch } from "@/lib/api/generated/tasks/tasks";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../../lib/task-cache";
import { TaskParentSelectField } from "../forms/task-parent-select-field";

export function GanttParentEditor({
  task,
  descendants,
}: {
  task: TaskRead;
  descendants: number[];
}) {
  const cache = useQueryClient();
  const [edit, setEdit] = useState<{ id: string; version: number }>();
  const ownParent = task.parent_task_id?.toString() ?? "";
  const change = useMutation({
    mutationFn: async ({ id, version }: NonNullable<typeof edit>) =>
      updateTaskTasksTaskIdPatch(task.id, {
        version,
        parent_task_id: id ? Number(id) : null,
        change_reason: "ガントで親タスクを変更",
      }),
    onSuccess: (saved) => {
      setTaskDetailCache(cache, saved.id, saved);
      void invalidateTaskProjectSurfaces(cache, task.project_id, {
        includeBoard: true,
      });
      setEdit(undefined);
    },
  });
  return (
    <Popover
      open={Boolean(edit)}
      onOpenChange={(open) => {
        if (change.isPending) return;
        change.reset();
        setEdit(open ? { id: ownParent, version: task.version } : undefined);
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          親タスクを変更
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2">
        <PopoverTitle>WBS上の移動先</PopoverTitle>
        <TaskParentSelectField
          projectId={task.project_id}
          label="移動先の親タスク"
          placeholder="最上位"
          value={edit?.id ?? ownParent}
          excludedTaskId={task.id}
          excludedTaskIds={descendants}
          onChange={(id) =>
            setEdit((current) => (current ? { ...current, id } : current))
          }
        />
        {change.error && (
          <p role="alert" className="text-sm text-destructive">
            {getApiErrorMessage(change.error)}
          </p>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!edit || edit.id === ownParent || change.isPending}
          onClick={() => edit && change.mutate(edit)}
        >
          移動を保存
        </Button>
      </PopoverContent>
    </Popover>
  );
}
