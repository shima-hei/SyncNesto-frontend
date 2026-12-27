"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import type { GridValue } from "@/components/shared/grids/use-table-grid";
import type { TaskRead, TaskUpdate } from "@/lib/api/generated/model";
import {
  readTaskTasksTaskIdGet as readTask,
  updateTaskTasksTaskIdPatch as updateTask,
} from "@/lib/api/generated/tasks/tasks";
import type { GridAddress, GridRange } from "@/lib/tables/grid-geometry";
import { planGridPaste } from "@/lib/tables/grid-paste";
import {
  invalidateTaskChangeLogs,
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../lib/task-cache";
import type { TaskGridColumn } from "../lib/task-list-columns";
import { planTaskListPaste } from "../lib/task-list-paste";
import { isTaskUpdateReflected } from "../lib/task-mappers";
import type { TaskFormValues } from "../types/task-form";

type Address = GridAddress<number, TaskGridColumn>;
type Scope = {
  projectId: number;
  scope: string;
  rows: readonly number[];
  columns: readonly TaskGridColumn[];
  getTask: (id: number) => TaskRead | undefined;
  value: (address: Address) => GridValue;
  assignees: Parameters<typeof planTaskListPaste>[0]["assignees"];
  taskTypes: Parameters<typeof planTaskListPaste>[0]["taskTypes"];
  phases: NonNullable<Parameters<typeof planTaskListPaste>[0]["phases"]>;
};

export function useTaskListPaste({
  projectId,
  scope,
  rows,
  columns,
  getTask,
  value,
  assignees,
  taskTypes,
  phases,
}: Scope) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<{
    scope: string;
    cells: ReturnType<typeof planGridPaste<number, TaskGridColumn>>;
    tasks: Map<number, TaskRead>;
    previousText: Map<string, string>;
    assignees: Scope["assignees"];
    taskTypes: Scope["taskTypes"];
    phases: Scope["phases"];
  }>();
  const [edit, setEdit] = useState<{
    scope: string;
    address: Address;
    task: TaskRead;
    values: TaskFormValues;
  }>();
  const [blankMode, setBlankMode] = useState<"keep" | "clear">("keep");
  const [allowPartial, setAllowPartial] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<{
    task: TaskRead;
    data: TaskUpdate;
  }>();
  const busy = useRef(false);

  if (draft && draft.scope !== scope && !pending) {
    setDraft(undefined);
    setStatus("一覧の表示が変わりました。貼り付けをやり直してください。");
  }
  if (edit && edit.scope !== scope) setEdit(undefined);

  const makePlan = (input: NonNullable<typeof draft>, mode: typeof blankMode) =>
    planTaskListPaste({
      cells: input.cells,
      tasks: input.tasks,
      before: ({ id, column }) =>
        input.previousText.get(`${id}:${column}`) ?? "",
      blankMode: mode,
      assignees: input.assignees,
      taskTypes: input.taskTypes,
      phases: input.phases,
    });
  const preview = draft && makePlan(draft, blankMode);
  const close = () => setDraft(undefined);

  function prepare(
    text: string,
    origin: Address,
    range?: GridRange<number, TaskGridColumn>,
  ) {
    if (busy.current) return;
    if (unconfirmed) {
      setStatus(
        `${unconfirmed.task.task_code} の保存結果を先に確認してください。`,
      );
      return;
    }
    setStatus("");
    setBlankMode("keep");
    setAllowPartial(false);
    try {
      const cells = planGridPaste(text, rows, columns, origin, range, true);
      const tasks = new Map<number, TaskRead>();
      const previousText = new Map<string, string>();
      for (const { address } of cells) {
        const task = getTask(address.id);
        if (task) tasks.set(address.id, task);
        previousText.set(
          `${address.id}:${address.column}`,
          String(value(address) ?? ""),
        );
      }
      const input = {
        scope,
        cells,
        tasks,
        previousText,
        assignees,
        taskTypes,
        phases,
      };
      const first = cells[0];
      if (cells.length === 1 && first.value.trim()) {
        const single = makePlan(input, "keep");
        const change = single.changes[0];
        if (!single.problems.length && change) {
          setEdit({
            scope,
            address: first.address,
            task: change.task,
            values: change.values,
          });
          return;
        }
        if (!single.problems.length) {
          setStatus("貼り付けで変わる値はありません。");
          return;
        }
      }
      setDraft(input);
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "貼り付け内容を確認できませんでした。",
      );
    }
  }

  async function refresh(tasks: TaskRead[]) {
    for (const task of tasks) setTaskDetailCache(client, task.id, task);
    await Promise.all([
      invalidateTaskProjectSurfaces(client, projectId, {
        includeBoard: true,
        refreshGantt: true,
      }),
      ...tasks.map(({ id }) => invalidateTaskChangeLogs(client, id)),
    ]);
  }

  async function apply() {
    if (
      !draft ||
      !preview ||
      preview.problems.length ||
      !preview.changes.length ||
      busy.current
    )
      return;
    if (preview.changes.length > 1 && !allowPartial) return;
    if (
      draft.scope !== scope ||
      preview.changes.some(
        ({ task }) => getTask(task.id)?.version !== task.version,
      )
    ) {
      setStatus("対象行または版が変わりました。貼り付けをやり直してください。");
      close();
      return;
    }
    busy.current = true;
    setPending(true);
    const saved: TaskRead[] = [];
    let failure = "";
    try {
      for (const { task, data } of preview.changes) {
        try {
          saved.push(await updateTask(task.id, data));
        } catch (error) {
          const state = mutationFailure(error);
          const label =
            state === "unknown"
              ? "結果不明"
              : state === "conflict"
                ? "版の競合"
                : "失敗";
          failure = `${task.task_code} ${label}`;
          if (state === "unknown") setUnconfirmed({ task, data });
          break;
        }
      }
      const remaining = preview.changes.slice(
        saved.length + Number(Boolean(failure)),
      );
      setStatus(
        [
          `保存済み ${saved.length}件${saved.length ? `（${saved.map(({ task_code }) => task_code).join("、")}）` : ""}`,
          failure,
          remaining.length
            ? `未処理 ${remaining.length}件（${remaining.map(({ task }) => task.task_code).join("、")}）`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
      await refresh(saved);
    } finally {
      close();
      setPending(false);
      busy.current = false;
    }
  }

  async function reconcile() {
    if (!unconfirmed || busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const { task, data } = unconfirmed;
      const latest = await readTask(task.id);
      if (
        latest.id !== task.id ||
        latest.project_id !== projectId ||
        latest.version < task.version
      )
        throw new Error();
      const reflected = isTaskUpdateReflected(data, latest);
      await refresh([latest]);
      setStatus(
        `${task.task_code} の版 ${latest.version} を取得。${reflected ? "貼り付け値の反映を確認しました。" : "貼り付け値の反映を確認できません。現在の値を確認してから操作してください。"}`,
      );
      setUnconfirmed(undefined);
    } catch {
      setStatus(
        `${unconfirmed.task.task_code} の保存結果を確認できませんでした。`,
      );
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  return {
    prepare,
    apply,
    close,
    preview,
    pending,
    unconfirmed,
    reconcile,
    status,
    edit,
    closeEdit: () => setEdit(undefined),
    blankMode,
    setBlankMode,
    allowPartial,
    setAllowPartial,
  };
}
