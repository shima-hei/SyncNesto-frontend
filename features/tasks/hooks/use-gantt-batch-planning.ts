"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import type {
  GanttPlanningChange,
  GanttPlanningConfirmation,
  TaskRead,
} from "@/lib/api/generated/model";
import {
  previewPlanningBatchProjectsProjectIdGanttPlanningPreviewPost,
  updatePlanningBatchProjectsProjectIdGanttPlanningPatch,
} from "@/lib/api/generated/project-schedule/project-schedule";
import { readTaskTasksTaskIdGet } from "@/lib/api/generated/tasks/tasks";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../lib/task-cache";

export function useGanttBatchPlanning(projectId: number) {
  const cache = useQueryClient();
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const [unknown, setUnknown] = useState<GanttPlanningChange[]>();

  const reconcile = async (rows: GanttPlanningChange[]) => {
    const confirmed: TaskRead[] = [];
    for (let index = 0; index < rows.length; index += 5) {
      confirmed.push(
        ...(await Promise.all(
          rows
            .slice(index, index + 5)
            .map(({ task_id }) => readTaskTasksTaskIdGet(task_id)),
        )),
      );
    }
    const byId = new Map(confirmed.map((task) => [task.id, task]));
    const unchanged = rows.every(
      (row) => byId.get(row.task_id)?.version === row.version,
    );
    const fields = [
      "assignee_id",
      "start_date",
      "due_date",
      "estimated_minutes",
      "planned_minutes",
      "remaining_minutes",
    ] as const;
    const matched = rows.every((row) => {
      const task = byId.get(row.task_id);
      return (
        task?.version === row.version + 1 &&
        fields.every(
          (field) => row[field] === undefined || task[field] === row[field],
        )
      );
    });
    confirmed.forEach((task) => setTaskDetailCache(cache, task.id, task));
    await invalidateTaskProjectSurfaces(cache, projectId, {
      includeBoard: true,
    });
    return { unchanged, matched };
  };

  const preview = async (rows: GanttPlanningChange[]) => {
    if (inFlight.current || unknown || !rows.length) return;
    inFlight.current = true;
    setPending(true);
    try {
      return await previewPlanningBatchProjectsProjectIdGanttPlanningPreviewPost(
        projectId,
        { rows },
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const save = async (
    rows: GanttPlanningChange[],
    confirmation: GanttPlanningConfirmation,
  ) => {
    if (inFlight.current || unknown || !rows.length) return false;
    inFlight.current = true;
    setPending(true);
    try {
      const saved =
        await updatePlanningBatchProjectsProjectIdGanttPlanningPatch(
          projectId,
          { rows, preview: confirmation },
        );
      saved.forEach((task) => setTaskDetailCache(cache, task.id, task));
      void invalidateTaskProjectSurfaces(cache, projectId, {
        includeBoard: true,
      });
      toast.success(`${saved.length}行の計画を保存しました。`);
      return true;
    } catch (error) {
      if (mutationFailure(error) === "unknown") {
        setUnknown(rows);
        toast.error("保存結果が不明です。現在値を確認してください。");
      } else {
        toast.error(getApiErrorMessage(error));
      }
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const checkUnknown = async () => {
    if (!unknown || inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    try {
      const result = await reconcile(unknown);
      if (result.matched) toast.info("現在値は送信した内容と一致しています。");
      else if (result.unchanged)
        toast.info("送信前の版から変更されていません。");
      else
        toast.warning("別の版を検出しました。現在値を確認し直してください。");
      setUnknown(undefined);
      return !result.unchanged;
    } catch (error) {
      toast.error(getApiErrorMessage(error));
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  return { preview, save, isPending, unknown: Boolean(unknown), checkUnknown };
}
