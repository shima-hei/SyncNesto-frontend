"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAuth } from "@/features/auth/providers/auth-provider";
import { ApiError } from "@/lib/api/error";
import type { TaskRead } from "@/lib/api/generated/model";
import { transferPhaseTasksProjectsProjectIdPhasesTransferTasksPost } from "@/lib/api/generated/phase-transfers/phase-transfers";
import { readTaskTasksTaskIdGet } from "@/lib/api/generated/tasks/tasks";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import {
  readStoredDraft,
  removeStoredDraft,
  writeStoredDraft,
} from "@/lib/draft/draft-storage";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";

import { getPlanningPhaseKey } from "../lib/planning-phases";
import {
  invalidateTaskChangeLogs,
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
  syncGanttAfterPlanningSave,
} from "../lib/task-cache";
import { toPhaseAssignment } from "../lib/task-mappers";

type Transfer = {
  scopedId: number;
  tasks: { id: number; version: number }[];
  from: string;
  to: string;
};

export function useGanttPhaseTransfer(projectId: number) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const session = user ? getDraftSession(user.id) : null;
  const scope = `task:${projectId}:gantt-phase-transfer`;
  const key = `${session}:${scope}`;
  const load = () => {
    try {
      const draft = readStoredDraft<Transfer>(
        user?.id,
        scope,
        1,
        session,
      )?.values;
      return draft?.scopedId === projectId && draft.tasks.length
        ? draft
        : undefined;
    } catch {
      return undefined;
    }
  };
  const [state, setState] = useState(() => ({ key, uncertain: load() }));
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  if (state.key !== key) setState({ key, uncertain: load() });
  const uncertain = state.key === key ? state.uncertain : undefined;
  const current = () =>
    Boolean(user && isCurrentDraftSession(user.id, session));
  const clear = () => {
    try {
      removeStoredDraft(user?.id, scope, session);
    } catch {
      toast.error("工程変更の確認記録を消去できませんでした。");
    }
    setState({ key, uncertain: undefined });
  };
  const refresh = async (
    tasks: readonly TaskRead[],
    before?: readonly TaskRead[],
  ) => {
    for (const task of tasks) setTaskDetailCache(queryClient, task.id, task);
    if (before)
      await syncGanttAfterPlanningSave(
        queryClient,
        projectId,
        [...before],
        [...tasks],
      );
    void invalidateTaskProjectSurfaces(queryClient, projectId, {
      includeBoard: true,
      includePhaseList: true,
      refreshGantt: !before,
    });
    for (const task of tasks)
      void invalidateTaskChangeLogs(queryClient, task.id);
  };
  const read = async (transfer: Transfer) => {
    const results: TaskRead[] = [];
    for (let offset = 0; offset < transfer.tasks.length; offset += 8) {
      const block = transfer.tasks.slice(offset, offset + 8);
      results.push(
        ...(await Promise.all(
          block.map(({ id }) => readTaskTasksTaskIdGet(id)),
        )),
      );
    }
    if (results.some((task) => task.project_id !== projectId))
      throw new Error("工程変更の確認対象が別の案件です。");
    return results;
  };

  const save = async (before: TaskRead[], destination: string) => {
    if (
      !current() ||
      uncertain ||
      inFlight.current ||
      !before.length ||
      before.length > 100
    )
      return;
    const source = getPlanningPhaseKey(before[0]);
    if (
      source === destination ||
      before.some(
        (task) =>
          task.project_id !== projectId || getPlanningPhaseKey(task) !== source,
      )
    )
      return;
    const transfer: Transfer = {
      scopedId: projectId,
      tasks: before.map(({ id, version }) => ({ id, version })),
      from: source,
      to: destination,
    };
    try {
      writeStoredDraft(user?.id, scope, transfer, 1, session);
    } catch {
      toast.error("変更結果を確認できる状態で再試行してください。");
      return;
    }
    let sent = false;
    inFlight.current = true;
    setBusy(true);
    try {
      const response =
        await transferPhaseTasksProjectsProjectIdPhasesTransferTasksPost(
          projectId,
          {
            tasks: transfer.tasks,
            destination: toPhaseAssignment(destination),
          },
        );
      sent = true;
      if (!current()) return;
      if (response.moved_count !== before.length)
        throw new Error("工程移動の件数を確認できませんでした。");
      const after = await read(transfer);
      if (!current()) return;
      if (
        after.some(
          (task, index) =>
            getPlanningPhaseKey(task) !== transfer.to ||
            task.version !== before[index].version + 1,
        )
      )
        throw new Error("工程移動後の版に別の変更があります。");
      await refresh(after, before);
      clear();
      return after;
    } catch (error) {
      if (!current()) return;
      if (
        !sent &&
        error instanceof ApiError &&
        error.status < 500 &&
        error.status !== 408
      ) {
        clear();
        if (error.status === 409)
          void invalidateTaskProjectSurfaces(queryClient, projectId);
        toast.error(getApiErrorMessage(error));
      } else {
        setState({ key, uncertain: transfer });
        toast.error(
          "工程変更の結果を確認できません。現在値を確認してください。",
        );
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const check = async () => {
    if (!uncertain || !current() || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const after = await read(uncertain);
      if (!current()) return;
      await refresh(after);
      const applied = after.every(
        (task, index) =>
          getPlanningPhaseKey(task) === uncertain.to &&
          task.version > uncertain.tasks[index].version,
      );
      const unchanged = after.every(
        (task, index) =>
          getPlanningPhaseKey(task) === uncertain.from &&
          task.version === uncertain.tasks[index].version,
      );
      clear();
      if (applied) toast.success("工程変更を確認しました。");
      else if (unchanged) toast.info("移動前の所属を確認しました。");
      else
        toast.info(
          "現在の所属を取得しました。各タスクの変更履歴を確認できます。",
        );
      return after;
    } catch {
      toast.error("現在の所属工程を取得できませんでした。");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return {
    busy,
    uncertain: Boolean(uncertain),
    save,
    check,
    isBlocked: () => inFlight.current || Boolean(uncertain),
  };
}
