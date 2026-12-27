"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { getApiTenant } from "@/lib/api/tenant-context";
import type { PhaseTransfer, TaskRead } from "@/lib/api/generated/model";
import { transferPhaseTasksProjectsProjectIdPhasesTransferTasksPost as postTransfer } from "@/lib/api/generated/phase-transfers/phase-transfers";
import { readTaskTasksTaskIdGet as readTask } from "@/lib/api/generated/tasks/tasks";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import {
  readStoredDraft,
  removeStoredDraft,
  writeStoredDraft,
} from "@/lib/draft/draft-storage";
import { isPhaseTransfer, phaseTaskResult } from "../lib/phase-task-result";
import {
  invalidateTaskChangeLogs,
  invalidateTaskProjectSurfaces,
} from "../lib/task-cache";

export type PhaseTaskTransfer = ReturnType<typeof usePhaseTaskTransfer>;

// One request per project across all expanded rows. A restored request is
// only used to read current values, never to repeat a write.
export function usePhaseTaskTransfer(projectId: number, enabled: boolean) {
  const { user } = useAuth();
  const client = useQueryClient();
  const session = user ? getDraftSession(user.id) : null;
  const tenant = getApiTenant();
  const scope = "task:" + projectId + ":phase-rows";
  const key = [scope, tenant, session, enabled].join(":");
  const current = () =>
    enabled &&
    user &&
    getApiTenant() === tenant &&
    isCurrentDraftSession(user.id, session);
  function load() {
    if (!current()) return;
    const value = readStoredDraft<unknown>(user?.id, scope, 1, session)?.values;
    return isPhaseTransfer(value) ? value : undefined;
  }
  function initial() {
    try {
      return { key, request: load() };
    } catch {
      return { key, request: undefined };
    }
  }
  const [state, setState] = useState(initial);
  if (state.key !== key) setState(initial());
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const request = state.key === key ? state.request : undefined;

  function clear(sent: PhaseTransfer) {
    if (!current()) return;
    try {
      const latest = load();
      if (latest && JSON.stringify(latest) !== JSON.stringify(sent)) {
        setState({ key, request: latest });
        return;
      }
      removeStoredDraft(user?.id, scope, session);
      setState({ key, request: undefined });
    } catch {
      setState({ key, request: sent });
      toast.error("所属変更の確認記録を消去できませんでした。");
    }
  }

  async function refresh(sent: PhaseTransfer) {
    await Promise.all([
      invalidateTaskProjectSurfaces(client, projectId, { includeBoard: true }),
      ...sent.tasks.map((task) => invalidateTaskChangeLogs(client, task.id)),
    ]);
  }

  async function send(sent: PhaseTransfer) {
    if (!current() || request || lock.current || !isPhaseTransfer(sent)) return;
    try {
      const stored = load();
      if (stored) {
        setState({ key, request: stored });
        return;
      }
      writeStoredDraft(user?.id, scope, sent, 1, session);
    } catch {
      toast.error("確認記録を保存できないため、所属変更を送信しませんでした。");
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      const result = await postTransfer(projectId, sent);
      if (!current()) return;
      if (result.moved_count !== sent.tasks.length)
        throw new Error("移動件数を確認できませんでした。");
      clear(sent);
      await refresh(sent);
      if (current()) return result;
    } catch (error) {
      if (!current()) return;
      if (mutationFailure(error) === "unknown") {
        setState({ key, request: sent });
        return;
      }
      clear(sent);
      throw error;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function check() {
    if (!current() || lock.current || !request) return;
    lock.current = true;
    setBusy(true);
    try {
      const latest: TaskRead[] = [];
      for (let start = 0; start < request.tasks.length; start += 8) {
        if (!current()) return;
        latest.push(
          ...(await Promise.all(
            request.tasks.slice(start, start + 8).map(({ id }) => readTask(id)),
          )),
        );
      }
      if (!current()) return;
      const result = phaseTaskResult(projectId, request, latest);
      await refresh(request);
      if (!current()) return;
      clear(request);
      if (result === "matched")
        toast.success(request.tasks.length + "件の移動先と版を確認しました。");
      else if (result === "unchanged") toast.info("移動前の版を確認しました。");
      else
        toast.info(
          "別の変更があります。最新の所属と変更履歴を確認してください。",
        );
    } catch {
      if (current()) toast.error("現在の所属と版を取得できませんでした。");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { send, check, busy, uncertain: request?.tasks.length ?? 0 };
}
