"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAuth } from "@/features/auth/providers/auth-provider";
import { getConflictCurrent } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import type { GanttPlanningChange, TaskRead } from "@/lib/api/generated/model";
import {
  readTaskTasksTaskIdGet,
  updateTaskPlanningTasksTaskIdPlanningPatch,
  updateTaskTasksTaskIdPatch,
} from "@/lib/api/generated/tasks/tasks";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import {
  readStoredDraft,
  removeStoredDraft,
  writeStoredDraft,
} from "@/lib/draft/draft-storage";

import {
  invalidateTaskChangeLogs,
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
  syncGanttAfterPlanningSave,
} from "../lib/task-cache";
import { toPhaseAssignment } from "../lib/task-mappers";
import {
  getPlanningDraftScope,
  getPlanningValidation,
  getProgressValidation,
  getTaskPlanningValues,
  isPlanningDirty,
  isPlanningReflected,
  readPlanningDrafts,
  rebaseAfterPlanningSave,
  toTaskProgressUpdate,
  toTaskPlanningUpdate,
  type TaskPlanningDraft,
  type TaskPlanningValues,
} from "../lib/task-planning";

import { useGanttBatchPlanning } from "./use-gantt-batch-planning";
import { useGanttPhaseTransfer } from "./use-gantt-phase-transfer";

export type PlanningRow = TaskPlanningDraft & {
  status: "draft" | "pending" | "error" | "conflict" | "unknown";
  message?: string;
  planningSaved?: boolean;
  queued?: Partial<TaskPlanningValues>;
  undoDates?: Pick<TaskRead, "actual_start_date" | "actual_end_date">;
};
export function displayedPlanningValues(
  row: PlanningRow | undefined,
  task: TaskRead,
) {
  if (!row) return getTaskPlanningValues(task);
  return row.queued ? { ...row.values, ...row.queued } : row.values;
}

function queuedDraft(
  task: TaskRead,
  queued: PlanningRow["queued"],
): PlanningRow | undefined {
  if (!queued) return;
  const draft: PlanningRow = {
    baseline: task,
    values: { ...getTaskPlanningValues(task), ...queued },
    status: "draft",
  };
  return isPlanningDirty(draft) ? draft : undefined;
}
type PlanningHistoryRow = {
  before: TaskRead;
  after: TaskRead;
  current: TaskRead;
  beforeVersion: number;
  afterVersion: number;
};
type PlanningHistory =
  | { kind: "single"; rows: [PlanningHistoryRow] }
  | { kind: "batch" | "phase"; rows: PlanningHistoryRow[] };
type HistoryDirection = "undo" | "redo";

function historyBatchChange(
  { before, after, current }: PlanningHistoryRow,
  direction: HistoryDirection,
): GanttPlanningChange {
  const target = direction === "undo" ? before : after;
  return {
    task_id: current.id,
    version: current.version,
    ...(before.assignee_id !== after.assignee_id && {
      assignee_id: target.assignee_id ?? null,
    }),
    ...(before.start_date !== after.start_date && {
      start_date: target.start_date ?? null,
    }),
    ...(before.due_date !== after.due_date && {
      due_date: target.due_date ?? null,
    }),
    ...(before.estimated_minutes !== after.estimated_minutes && {
      estimated_minutes: target.estimated_minutes ?? null,
    }),
    ...(before.planned_minutes !== after.planned_minutes && {
      planned_minutes: target.planned_minutes ?? null,
    }),
    ...(before.remaining_minutes !== after.remaining_minutes && {
      remaining_minutes: target.remaining_minutes ?? null,
    }),
    change_reason:
      direction === "undo"
        ? "ガントで一括変更を元に戻す"
        : "ガントで一括変更をやり直す",
  };
}

function historyRow(before: TaskRead, after: TaskRead): PlanningHistoryRow {
  return {
    before,
    after,
    current: after,
    beforeVersion: before.version,
    afterVersion: after.version,
  };
}

function rebaseHistory(
  entry: PlanningHistory,
  updated: Map<number, TaskRead>,
  edge: "beforeVersion" | "afterVersion",
  allow: (row: PlanningHistoryRow) => boolean = () => true,
): PlanningHistory {
  const rebase = (row: PlanningHistoryRow) => {
    const current = updated.get(row.current.id);
    return current && allow(row)
      ? { ...row, current, [edge]: current.version }
      : row;
  };
  return entry.kind === "single"
    ? { kind: "single", rows: [rebase(entry.rows[0])] }
    : { kind: entry.kind, rows: entry.rows.map(rebase) };
}

const EMPTY_ROWS: Record<number, PlanningRow> = {};

export function useTaskPlanning(projectId: number) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const session = user ? getDraftSession(user.id) : null;
  const scope = getPlanningDraftScope(projectId);
  const key = `${session}:${scope}`;
  const batch = useGanttBatchPlanning(
    projectId,
    session ? key : null,
    !user?.demo,
  );
  const phaseTransfer = useGanttPhaseTransfer(projectId);
  const [state, setState] = useState({
    key,
    rows: {} as Record<number, PlanningRow>,
    handled: false,
  });
  const [storageError, setStorageError] = useState(false);
  const [comparison, setComparison] = useState<{
    draft: PlanningRow;
    current: TaskRead;
  } | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [editorTask, setEditorTask] = useState<TaskRead | null>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const [lastSaved, setLastSaved] = useState<{
    task: TaskRead;
    revision: number;
  } | null>(null);
  const [history, setHistory] = useState<{
    undo: PlanningHistory[];
    redo: PlanningHistory[];
  }>({ undo: [], redo: [] });
  const historyActions = useRef<{ undo?: () => void; redo?: () => void }>({});
  const rowsRef = useRef(state.rows);
  const inFlight = useRef(new Set<number>());
  const activeKey = useRef(key);
  if (state.key !== key) {
    setState({ key, rows: {}, handled: false });
    setComparison(null);
    setEditorTask(null);
    setLastSaved(null);
    setStorageError(false);
    setHistory({ undo: [], redo: [] });
  }
  const rows = state.key === key ? state.rows : EMPTY_ROWS;
  useLayoutEffect(() => {
    activeKey.current = key;
    rowsRef.current = rows;
  }, [key, rows]);
  useEffect(() => {
    const handleUndo = (event: KeyboardEvent) => {
      const action = event.shiftKey
        ? historyActions.current.redo
        : historyActions.current.undo;
      if (
        !action ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest(
              'input, textarea, select, [role="dialog"]',
            ))) ||
        event.isComposing ||
        event.repeat ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "z"
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      action();
    };
    document.addEventListener("keydown", handleUndo, true);
    return () => {
      document.removeEventListener("keydown", handleUndo, true);
    };
  }, [key]);
  const stored = useMemo(() => {
    try {
      return readStoredDraft<
        Record<
          number,
          TaskPlanningDraft & {
            uncertain?: boolean;
            queued?: Partial<TaskPlanningValues>;
            planningSaved?: boolean;
            undoDates?: PlanningRow["undoDates"];
          }
        >
      >(user?.id, scope, 1, session);
    } catch {
      return null;
    }
  }, [scope, session, user?.id]);
  const pendingDraft = !state.handled && stored ? stored : null;
  const hasUnsaved = Object.keys(rows).length > 0;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);
  const isActive = () =>
    Boolean(
      user &&
      activeKey.current === key &&
      isCurrentDraftSession(user.id, session),
    );
  const persistRows = (next: Record<number, PlanningRow>) => {
    if (!isActive()) return;
    rowsRef.current = next;
    setState({ key, rows: next, handled: true });
    try {
      const saved = Object.fromEntries(
        Object.entries(next).map(([id, row]) => [
          id,
          {
            baseline: row.baseline,
            values: row.values,
            queued: row.queued,
            uncertain: row.status === "pending" || row.status === "unknown",
            planningSaved: row.planningSaved,
            undoDates: row.undoDates,
          },
        ]),
      );
      if (Object.keys(saved).length)
        writeStoredDraft(user?.id, scope, saved, 1, session);
      else removeStoredDraft(user?.id, scope, session);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };
  const discard = (taskId: number) => {
    if (inFlight.current.has(taskId)) return;
    const next = { ...rowsRef.current };
    delete next[taskId];
    persistRows(next);
  };
  const edit = (task: TaskRead, changes: Partial<TaskPlanningValues>) => {
    if (
      pendingDraft ||
      batch.isBlocked() ||
      phaseTransfer.isBlocked() ||
      inFlight.current.has(task.id)
    )
      return;
    const previous = rowsRef.current[task.id];
    if (previous?.status === "unknown" || previous?.status === "conflict")
      return;
    const values = previous?.values ?? getTaskPlanningValues(task);
    if (
      Object.entries(changes).every(
        ([key, value]) => values[key as keyof TaskPlanningValues] === value,
      )
    )
      return;
    if (history.redo.length)
      setHistory((entries) => ({ ...entries, redo: [] }));
    const row: PlanningRow = {
      baseline: previous?.baseline ?? task,
      values: {
        ...values,
        ...changes,
      },
      status: "draft",
      planningSaved: previous?.planningSaved,
      undoDates: previous?.undoDates,
    };
    const next = { ...rowsRef.current, [task.id]: row };
    if (!isPlanningDirty(row)) delete next[task.id];
    persistRows(next);
  };
  const confirm = async (taskId: number) => {
    const row = rowsRef.current[taskId];
    if (!row || inFlight.current.has(taskId)) return;
    setCheckingId(taskId);
    inFlight.current.add(taskId);
    try {
      const current = await readTaskTasksTaskIdGet(taskId);
      if (!isActive()) return;
      if (current.project_id !== projectId)
        throw new Error("確認対象のプロジェクトが異なります。");
      setTaskDetailCache(queryClient, taskId, current);
      if (row.status === "unknown" && isPlanningReflected(row, current)) {
        const next = { ...rowsRef.current };
        const draft = queuedDraft(current, row.queued);
        if (draft) next[taskId] = draft;
        else delete next[taskId];
        persistRows(next);
        void invalidateTaskProjectSurfaces(queryClient, projectId);
      } else
        setComparison({
          draft: {
            ...row,
            values: displayedPlanningValues(row, row.baseline),
            queued: undefined,
          },
          current,
        });
    } catch {
      if (isActive())
        persistRows({
          ...rowsRef.current,
          [taskId]: {
            ...row,
            message:
              "現在値を取得できませんでした。入力を保持しています。再度確認してください。",
          },
        });
    } finally {
      inFlight.current.delete(taskId);
      if (isActive()) setCheckingId(null);
    }
  };
  const save = async (task: TaskRead, { inlineFeedback = false } = {}) => {
    const row = rowsRef.current[task.id];
    if (
      !isActive() ||
      !row ||
      batch.isBlocked() ||
      phaseTransfer.isBlocked() ||
      inFlight.current.has(task.id) ||
      row.status === "unknown" ||
      row.status === "conflict"
    )
      return;
    const dateChanged =
      row.values.startDate !== (row.baseline.start_date ?? "") ||
      row.values.dueDate !== (row.baseline.due_date ?? "");
    const validation =
      getPlanningValidation(row.values, dateChanged) ??
      getProgressValidation(row);
    if (validation) {
      persistRows({
        ...rowsRef.current,
        [task.id]: { ...row, status: "error", message: validation },
      });
      if (!inlineFeedback) toast.error(validation);
      return;
    }
    if (task.version > row.baseline.version) {
      void confirm(task.id);
      return;
    }
    inFlight.current.add(task.id);
    persistRows({
      ...rowsRef.current,
      [task.id]: { ...row, status: "pending", message: undefined },
    });
    let pending: PlanningRow = row;
    let saved = row.baseline;
    let runNext = false;
    try {
      const plan = toTaskPlanningUpdate(row);
      if (Object.keys(plan).length > 1) {
        saved = await updateTaskPlanningTasksTaskIdPlanningPatch(task.id, plan);
        if (!isActive()) return;
        pending = {
          ...rebaseAfterPlanningSave(row, saved),
          status: "pending",
          planningSaved: true,
          undoDates: row.undoDates,
        };
        const queued = rowsRef.current[task.id]?.queued;
        setTaskDetailCache(queryClient, saved.id, saved);
        persistRows({ ...rowsRef.current, [task.id]: { ...pending, queued } });
      }
      const progress = toTaskProgressUpdate(pending);
      const phaseChanged =
        pending.values.phaseAssignment !==
        getTaskPlanningValues(pending.baseline).phaseAssignment;
      if (progress || phaseChanged)
        saved = await updateTaskTasksTaskIdPatch(task.id, {
          version: pending.baseline.version,
          ...progress,
          ...pending.undoDates,
          ...(phaseChanged && {
            phase_assignment: toPhaseAssignment(pending.values.phaseAssignment),
          }),
        });
      if (!isActive()) return;
      setTaskDetailCache(queryClient, saved.id, saved);
      const next = { ...rowsRef.current };
      const draft = queuedDraft(saved, next[saved.id]?.queued);
      if (draft) next[saved.id] = draft;
      else delete next[saved.id];
      persistRows(next);
      runNext = Boolean(draft);
      setLastSaved((previous) => ({
        task: saved,
        revision: (previous?.revision ?? 0) + 1,
      }));
      if (row.undoDates)
        toast.success(
          row.values.changeReason.includes("やり直す")
            ? `「${saved.title}」の変更をやり直しました。`
            : `「${saved.title}」の変更を元に戻しました。`,
        );
      else notifySaved(row.baseline, saved, inlineFeedback);
      // 保存成功を、後続の再取得失敗で取り消さない。
      if (!progress)
        void syncGanttAfterPlanningSave(
          queryClient,
          projectId,
          [row.baseline],
          [saved],
        );
      void invalidateTaskProjectSurfaces(queryClient, projectId, {
        includeBoard: true,
        includePhaseList: Boolean(progress) || phaseChanged,
        refreshGantt: Boolean(progress),
      });
      if (phaseChanged) void invalidateTaskChangeLogs(queryClient, task.id);
      return saved;
    } catch (error) {
      if (!isActive()) return;
      const current = getConflictCurrent<TaskRead>(error);
      const knownFailure =
        error instanceof ApiError && error.status < 500 && error.status !== 408;
      if (current && row.undoDates && !pending.planningSaved) {
        const next = { ...rowsRef.current };
        delete next[task.id];
        persistRows(next);
        void invalidateTaskProjectSurfaces(queryClient, projectId);
        toast.error("別の更新があるため、元に戻せませんでした。");
        return;
      }
      const message = current
        ? "他の更新があります。現在値と入力を比較してください。"
        : knownFailure
          ? error.message
          : "保存結果が不明です。自動再送せず、現在値を確認してください。";
      const queued = rowsRef.current[task.id]?.queued;
      const failed: PlanningRow = {
        ...pending,
        values:
          knownFailure && queued
            ? { ...pending.values, ...queued }
            : pending.values,
        queued: knownFailure ? undefined : queued,
        status: current ? "conflict" : knownFailure ? "error" : "unknown",
        message: pending.planningSaved
          ? `担当・日程などの計画項目は保存済みです。${message}`
          : message,
      };
      persistRows({ ...rowsRef.current, [task.id]: failed });
      if (pending.planningSaved)
        void invalidateTaskProjectSurfaces(queryClient, projectId);
      if (current) setComparison({ draft: failed, current });
      if (!inlineFeedback) toast.error(failed.message);
    } finally {
      inFlight.current.delete(task.id);
      if (runNext && isActive()) void save(saved);
    }
  };
  const appendHistory = (entry: PlanningHistory) => {
    setHistory((entries) => ({
      undo: [...entries.undo.slice(-49), entry],
      redo: [],
    }));
  };
  const recordBatch = (before: TaskRead[], after: TaskRead[]) => {
    if (!isActive()) return;
    const byId = new Map(after.map((task) => [task.id, task]));
    const rows = before.flatMap((task) => {
      const saved = byId.get(task.id);
      return saved ? [historyRow(task, saved)] : [];
    });
    if (rows.length) appendHistory({ kind: "batch", rows });
  };
  const movePhaseTasks = async (before: TaskRead[], destination: string) => {
    if (
      pendingDraft ||
      batch.isBlocked() ||
      inFlight.current.size ||
      before.some(({ id }) => rowsRef.current[id])
    )
      return;
    const after = await phaseTransfer.save(before, destination);
    if (after && isActive()) {
      appendHistory({
        kind: "phase",
        rows: before.map((task, index) => historyRow(task, after[index])),
      });
      toast.success(`${after.length}件の所属工程を変更しました。`);
    }
    return after;
  };
  const notifySaved = (
    before: TaskRead,
    saved: TaskRead,
    inlineFeedback: boolean,
  ) => {
    appendHistory({
      kind: "single",
      rows: [historyRow(before, saved)],
    });
    if (inlineFeedback) return;
    toast.success(`「${saved.title}」を変更しました。`, {
      position: "bottom-center",
      duration: 10000,
      closeButton: true,
      description: "Ctrl+Z / ⌘Z",
      action: {
        label: "元に戻す",
        onClick: () => historyActions.current.undo?.(),
      },
    });
  };
  const applyHistory = async (direction: HistoryDirection) => {
    if (
      !isActive() ||
      batch.isBlocked() ||
      phaseTransfer.isBlocked() ||
      inFlight.current.size
    )
      return;
    if (direction === "undo") {
      const draft = Object.values(rowsRef.current).findLast(
        (row) => row.status === "draft",
      );
      if (draft) {
        discard(draft.baseline.id);
        return;
      }
    }
    const entry = history[direction].at(-1);
    if (!entry || entry.rows.some(({ current }) => rowsRef.current[current.id]))
      return;
    const transfer = (saved: TaskRead[]) => {
      if (!isActive()) return;
      const byId = new Map(saved.map((task) => [task.id, task]));
      const opposite = direction === "undo" ? "redo" : "undo";
      setHistory((entries) => {
        if (entries[direction].at(-1) !== entry) return entries;
        const remaining = entries[direction].slice(0, -1);
        const updated = new Map<number, TaskRead>();
        for (const row of entry.rows) {
          const current = byId.get(row.current.id);
          if (!current) continue;
          updated.set(current.id, current);
          const previous = remaining.findLastIndex((item) =>
            item.rows.some((candidate) => candidate.current.id === current.id),
          );
          if (previous === -1) continue;
          const previousEntry = remaining[previous];
          const rebased = rebaseHistory(
            previousEntry,
            new Map([[current.id, current]]),
            direction === "undo" ? "afterVersion" : "beforeVersion",
            (candidate) =>
              direction === "undo"
                ? candidate.afterVersion === row.beforeVersion
                : candidate.beforeVersion === row.afterVersion,
          );
          remaining[previous] = rebased;
        }
        return {
          ...entries,
          [direction]: remaining,
          [opposite]: [
            ...entries[opposite],
            rebaseHistory(
              entry,
              updated,
              direction === "undo" ? "beforeVersion" : "afterVersion",
            ),
          ],
        };
      });
    };
    if (entry.kind === "phase") {
      const first = entry.rows[0];
      const target = direction === "undo" ? first.before : first.after;
      const after = await phaseTransfer.save(
        entry.rows.map(({ current }) => current),
        getTaskPlanningValues(target).phaseAssignment,
      );
      if (after) transfer(after);
      return;
    }
    if (entry.kind === "batch") {
      const changes = entry.rows.map((row) =>
        historyBatchChange(row, direction),
      );
      const confirmation = await batch.preview(changes);
      if (confirmation && isActive())
        await batch.save(
          changes,
          confirmation,
          transfer,
          entry.rows.map(({ current }) => current),
        );
      return;
    }
    const [{ before, after, current }] = entry.rows;
    const target = direction === "undo" ? before : after;
    const inverse: PlanningRow = {
      baseline: current,
      values: {
        ...getTaskPlanningValues(target),
        changeReason:
          direction === "undo"
            ? "ガントで変更を元に戻す"
            : "ガントで変更をやり直す",
      },
      status: "draft",
      undoDates: {
        ...(target.actual_start_date !== current.actual_start_date
          ? { actual_start_date: target.actual_start_date ?? null }
          : {}),
        ...(target.actual_end_date !== current.actual_end_date
          ? { actual_end_date: target.actual_end_date ?? null }
          : {}),
      },
    };
    persistRows({ ...rowsRef.current, [current.id]: inverse });
    const saved = await save(current);
    if (saved) transfer([saved]);
  };
  const isSavingRow = Object.values(rows).some(
    (row) => row.status === "pending",
  );
  const isSaving = batch.isPending || isSavingRow || phaseTransfer.busy;
  const canUndo =
    !isSaving &&
    !batch.unknown &&
    !phaseTransfer.uncertain &&
    (Object.values(rows).some((row) => row.status === "draft") ||
      history.undo.length > 0);
  const canRedo =
    !isSaving &&
    !batch.unknown &&
    !phaseTransfer.uncertain &&
    history.redo.length > 0;
  useLayoutEffect(() => {
    historyActions.current = {
      undo: canUndo ? () => void applyHistory("undo") : undefined,
      redo: canRedo ? () => void applyHistory("redo") : undefined,
    };
  });

  const commit = async (
    task: TaskRead,
    changes: Partial<TaskPlanningValues>,
  ) => {
    const previous = rowsRef.current[task.id];
    if (previous?.status === "pending" && inFlight.current.has(task.id)) {
      if (!isActive() || previous.undoDates) return;
      const values = displayedPlanningValues(previous, task);
      if (
        Object.entries(changes).every(
          ([field, value]) =>
            values[field as keyof TaskPlanningValues] === value,
        )
      )
        return;
      persistRows({
        ...rowsRef.current,
        [task.id]: { ...previous, queued: { ...previous.queued, ...changes } },
      });
      return;
    }
    edit(task, changes);
    if (rowsRef.current[task.id] === previous) return;
    if (previous && previous.status !== "error" && rowsRef.current[task.id]) {
      toast.info("下書きを更新しました。「編集中の計画」から保存できます。");
      return;
    }
    return save(task);
  };

  return {
    projectId,
    rows,
    batch,
    phaseTransfer: {
      busy: phaseTransfer.busy,
      uncertain: phaseTransfer.uncertain,
      check: phaseTransfer.check,
      move: movePhaseTasks,
    },
    isSavingRow,
    recordBatch,
    edit,
    commit,
    save,
    discard,
    confirm,
    checkingId,
    pendingDraft,
    storageError,
    comparison,
    editorTask,
    lastSaved,
    canUndo,
    canRedo,
    undo: () => void applyHistory("undo"),
    redo: () => void applyHistory("redo"),
    openEditor: (task: TaskRead, trigger: HTMLElement) => {
      editorTrigger.current = trigger;
      setEditorTask(task);
    },
    restoreEditorFocus: () => {
      const trigger = editorTrigger.current;
      editorTrigger.current = null;
      if (!trigger?.isConnected) return false;
      trigger.focus({ preventScroll: true });
      return document.activeElement === trigger;
    },
    closeEditor: () => setEditorTask(null),
    closeComparison: () => setComparison(null),
    resolveComparison: (values: TaskPlanningValues) => {
      if (!comparison) return;
      const row: PlanningRow = {
        baseline: comparison.current,
        values,
        status: "draft",
        undoDates: comparison.draft.undoDates,
      };
      const next = { ...rowsRef.current, [row.baseline.id]: row };
      if (!isPlanningDirty(row)) delete next[row.baseline.id];
      persistRows(next);
      setComparison(null);
    },
    restore: () => {
      const valid = readPlanningDrafts(stored?.values, projectId);
      persistRows(
        Object.fromEntries(
          Object.entries(valid).map(([id, draft]) => [
            id,
            {
              ...draft,
              planningSaved: stored?.values[Number(id)]?.planningSaved,
              queued: Object.fromEntries(
                Object.entries(stored?.values[Number(id)]?.queued ?? {}).filter(
                  ([field, value]) =>
                    Object.hasOwn(draft.values, field) &&
                    typeof value === "string",
                ),
              ),
              undoDates: stored?.values[Number(id)]?.undoDates,
              status: stored?.values[Number(id)]?.uncertain
                ? "unknown"
                : "draft",
            },
          ]),
        ),
      );
    },
    discardStored: () => persistRows({}),
  };
}

export type TaskPlanningController = ReturnType<typeof useTaskPlanning>;
