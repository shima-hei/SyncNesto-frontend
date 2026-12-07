"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
  syncGanttAfterPlanningSave,
} from "../lib/task-cache";

const changed = "syncnesto-gantt-save-receipt";

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}

function readReceipt(raw: string | null): GanttPlanningChange[] | undefined {
  if (!raw) return;
  try {
    const rows = JSON.parse(raw) as GanttPlanningChange[];
    if (
      Array.isArray(rows) &&
      rows.length > 0 &&
      rows.length <= 100 &&
      rows.every(
        (row) =>
          Number.isSafeInteger(row?.task_id) &&
          row.task_id > 0 &&
          Number.isSafeInteger(row.version) &&
          row.version > 0,
      )
    )
      return rows;
  } catch {
    return;
  }
}

export function useGanttBatchPlanning(
  projectId: number,
  scope: string | null,
  persistAcrossReload: boolean,
) {
  const cache = useQueryClient();
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const activeScope = useRef(scope);
  useLayoutEffect(() => {
    activeScope.current = scope;
    return () => {
      activeScope.current = null;
    };
  }, [scope]);
  const isActive = () => scope !== null && activeScope.current === scope;
  const key =
    scope && persistAcrossReload ? `syncnesto:gantt-receipt:${scope}` : null;
  const snapshot = useCallback(() => {
    if (!key) return null;
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);
  const receipt = useSyncExternalStore(subscribe, snapshot, () => null);
  const [unknown, setUnknown] = useState<{
    scope: string | null;
    rows: GanttPlanningChange[];
    onSaved: (tasks: TaskRead[]) => void;
  }>();
  const remembered = unknown?.scope === scope ? unknown : undefined;
  const unconfirmed = remembered?.rows ?? readReceipt(receipt);
  const isBlocked = () =>
    !isActive() || inFlight.current || Boolean(unconfirmed);
  const storeReceipt = (rows?: GanttPlanningChange[]) => {
    if (!key) return;
    try {
      if (rows) sessionStorage.setItem(key, JSON.stringify(rows));
      else sessionStorage.removeItem(key);
      window.dispatchEvent(new Event(changed));
    } catch {
      // The in-memory receipt is still available until this page is closed.
    }
  };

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
    if (confirmed.some((task) => task.project_id !== projectId))
      throw new Error("確認対象の案件が異なります。");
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
    if (!isActive()) return;
    confirmed.forEach((task) => setTaskDetailCache(cache, task.id, task));
    await invalidateTaskProjectSurfaces(cache, projectId, {
      includeBoard: true,
    });
    return { unchanged, matched, confirmed };
  };

  const preview = async (rows: GanttPlanningChange[]) => {
    if (isBlocked() || !rows.length) return;
    inFlight.current = true;
    setPending(true);
    try {
      const response =
        await previewPlanningBatchProjectsProjectIdGanttPlanningPreviewPost(
          projectId,
          { rows },
        );
      if (isActive()) return response;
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
    onSaved: (tasks: TaskRead[]) => void,
    before: TaskRead[],
  ) => {
    if (isBlocked() || !rows.length) return false;
    inFlight.current = true;
    setPending(true);
    storeReceipt(rows);
    try {
      const saved =
        await updatePlanningBatchProjectsProjectIdGanttPlanningPatch(
          projectId,
          { rows, preview: confirmation },
        );
      storeReceipt();
      if (!isActive()) return false;
      saved.forEach((task) => setTaskDetailCache(cache, task.id, task));
      void syncGanttAfterPlanningSave(cache, projectId, before, saved);
      void invalidateTaskProjectSurfaces(cache, projectId, {
        includeBoard: true,
        includePhaseList: false,
        refreshGantt: false,
      });
      onSaved(saved);
      toast.success(`${saved.length}行の計画を保存しました。`);
      return true;
    } catch (error) {
      if (mutationFailure(error) === "unknown") {
        if (isActive()) {
          setUnknown({ scope, rows, onSaved });
          toast.error("保存結果が不明です。現在値を確認してください。");
        }
      } else {
        storeReceipt();
        toast.error(getApiErrorMessage(error));
      }
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const checkUnknown = async () => {
    if (!unconfirmed || inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    try {
      const result = await reconcile(unconfirmed);
      if (!result || !isActive()) return false;
      if (result.matched) {
        remembered?.onSaved(result.confirmed);
        toast.info("現在値は送信した内容と一致しています。");
      } else if (result.unchanged)
        toast.info("送信前の版から変更されていません。");
      else
        toast.warning("別の版を検出しました。現在値を確認し直してください。");
      storeReceipt();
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
  return {
    preview,
    save,
    isPending,
    unknown: !isPending && Boolean(unconfirmed),
    isBlocked,
    checkUnknown,
  };
}
