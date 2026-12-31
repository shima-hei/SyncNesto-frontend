"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type {
  ScheduleAssumptionInput,
  ScheduleAssumptionRead,
  ScheduleSource,
  TaskRead,
} from "@/lib/api/generated/model";
import { useListDocumentsProjectsProjectIdDocumentsGet } from "@/lib/api/generated/documents/documents";
import {
  createAssumptionProjectsProjectIdGanttAssumptionsPost,
  deleteAssumptionProjectsProjectIdGanttAssumptionsAssumptionIdDelete,
  getListAssumptionsProjectsProjectIdGanttAssumptionsGetQueryKey,
  updateAssumptionProjectsProjectIdGanttAssumptionsAssumptionIdPut,
  useListAssumptionsProjectsProjectIdGanttAssumptionsGet,
} from "@/lib/api/generated/project-schedule/project-schedule";
import { toCalendarDate, toCalendarDateInput } from "@/lib/format/date";
import { TaskParentSelectField } from "../forms/task-parent-select-field";
import { TaskRequirementSelectField } from "../forms/task-requirement-select-field";

const states: Record<ScheduleAssumptionInput["state"], string> = {
  unconfirmed: "未確定",
  waiting: "回答待ち",
  resolved: "確定・回答済み",
};

export const isOverdueAssumption = (
  item: ScheduleAssumptionRead,
  today: string,
) =>
  item.state !== "resolved" &&
  Boolean(item.needed_on && item.needed_on < today);

export function GanttAssumptions({
  projectId,
  tasks,
  canUpdate,
  onLocate,
}: {
  projectId: number;
  tasks: TaskRead[];
  canUpdate: boolean;
  onLocate: (id: number) => void;
}) {
  const [editing, setEditing] = useState<"new" | ScheduleAssumptionRead>();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const today = toCalendarDateInput(toCalendarDate(new Date()));
  const query = useListAssumptionsProjectsProjectIdGanttAssumptionsGet(
    projectId,
    { query: { retry: false } },
  );
  if (query.error)
    return (
      <DataLoadError
        resourceName="前提"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const term = search.trim().toLocaleLowerCase();
  const rows = (query.data ?? []).filter((item) => {
    const matchesStatus =
      filter === "all" ||
      (filter === "overdue"
        ? isOverdueAssumption(item, today)
        : item.state === "unconfirmed");
    return (
      matchesStatus &&
      (!term ||
        [item.title, item.contact ?? ""].some((value) =>
          value.toLocaleLowerCase().includes(term),
        ))
    );
  });
  return (
    <section className="space-y-2" aria-label="日程の前提">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">日程の前提</h2>
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="前提を検索"
          placeholder="前提・相手を検索"
          className="h-8 w-56"
        />
        <select
          aria-label="前提の絞り込み"
          value={filter}
          className="h-8 rounded-md border bg-background px-2 text-xs"
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">すべて</option>
          <option value="overdue">期限超過</option>
          <option value="unconfirmed">未確定</option>
        </select>
        {filter === "overdue" && (
          <span className="text-xs text-muted-foreground">基準日 {today}</span>
        )}
        {canUpdate && (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => setEditing("new")}
          >
            前提を追加
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[47rem] text-left text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              {[
                "内容",
                "影響タスク",
                "必要日",
                "相手",
                "状態",
                "出典",
                "操作",
              ].map((title) => (
                <th key={title} scope="col" className="px-3 py-2">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((item) => {
              const href = getSourceHref(projectId, item);
              return (
                <tr key={item.id}>
                  <td
                    className="max-w-72 truncate px-3 py-2"
                    title={item.title}
                  >
                    {item.title}
                  </td>
                  <td className="max-w-72 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2">
                      {item.task_ids?.map((id) => {
                        const task = byId.get(id);
                        if (!task) return null;
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1"
                          >
                            <Link
                              href={`/projects/joined/${projectId}/tasks/${id}`}
                              prefetch={false}
                              title={task.title}
                              className="text-primary underline"
                            >
                              {task.task_code}
                            </Link>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1 text-xs"
                              onClick={() => onLocate(id)}
                              aria-label={`${task.task_code}をガントで表示`}
                            >
                              表示
                            </Button>
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {item.needed_on ?? "期限未設定"}
                  </td>
                  <td
                    className="max-w-32 truncate px-3 py-2"
                    title={item.contact ?? undefined}
                  >
                    {item.contact ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    {states[item.state]}{" "}
                    {isOverdueAssumption(item, today) && (
                      <span className="font-medium text-destructive">
                        期限超過
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {href ? (
                      <Link
                        href={href}
                        prefetch={false}
                        className="text-primary underline"
                      >
                        出典を開く
                      </Link>
                    ) : item.source_unavailable ? (
                      "参照不可"
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {canUpdate && !item.source_unavailable && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(item)}
                      >
                        編集
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-muted-foreground">
                  {query.isLoading
                    ? "前提を取得しています。"
                    : "表示する前提はありません。"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && (
        <AssumptionDialog
          projectId={projectId}
          row={editing === "new" ? undefined : editing}
          tasks={byId}
          onClose={() => setEditing(undefined)}
        />
      )}
    </section>
  );
}

function getSourceHref(projectId: number, row: ScheduleAssumptionRead) {
  const source = row.source;
  if (!source) return;
  const path = `/projects/joined/${projectId}`;
  if (source.kind === "task") return `${path}/tasks/${source.id}`;
  if (source.kind === "document") return `${path}/documents/${source.id}`;
  if (row.source_document_id)
    return `${path}/requirements/${row.source_document_id}/items/${source.id}`;
}

function AssumptionDialog({
  projectId,
  row,
  tasks,
  onClose,
}: {
  projectId: number;
  row?: ScheduleAssumptionRead;
  tasks: ReadonlyMap<number, TaskRead>;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [title, setTitle] = useState(row?.title ?? "");
  const [needed, setNeeded] = useState(row?.needed_on ?? "");
  const [contact, setContact] = useState(row?.contact ?? "");
  const [state, setState] = useState<ScheduleAssumptionInput["state"]>(
    row?.state ?? "unconfirmed",
  );
  const [ids, setIds] = useState(row?.task_ids ?? []);
  const [sourceKind, setSourceKind] = useState<ScheduleSource["kind"] | "">(
    row?.source?.kind ?? "",
  );
  const [sourceId, setSourceId] = useState(
    row?.source?.id ? String(row.source.id) : "",
  );
  const [documentSearch, setDocumentSearch] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const documents = useListDocumentsProjectsProjectIdDocumentsGet(
    projectId,
    { q: documentSearch || undefined, page_size: 20 },
    { query: { enabled: sourceKind === "document", retry: false } },
  );
  const change = useMutation({
    mutationFn: async (remove: boolean) => {
      const input: ScheduleAssumptionInput = {
        title,
        needed_on: needed || null,
        contact: contact.trim() || null,
        state,
        task_ids: ids,
        source:
          sourceKind && sourceId
            ? { kind: sourceKind, id: Number(sourceId) }
            : null,
      };
      if (!row)
        await createAssumptionProjectsProjectIdGanttAssumptionsPost(
          projectId,
          input,
        );
      else if (remove)
        await deleteAssumptionProjectsProjectIdGanttAssumptionsAssumptionIdDelete(
          projectId,
          row.id,
          { version: row.version },
        );
      else
        await updateAssumptionProjectsProjectIdGanttAssumptionsAssumptionIdPut(
          projectId,
          row.id,
          { ...input, version: row.version },
        );
    },
    onSuccess: async () => {
      await cache.invalidateQueries({
        queryKey:
          getListAssumptionsProjectsProjectIdGanttAssumptionsGetQueryKey(
            projectId,
          ),
      });
      onClose();
    },
  });
  const selectStyle = "h-8 rounded-md border bg-background px-2";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !change.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{row ? "前提を編集" : "前提を追加"}</DialogTitle>
          <DialogDescription>
            必要日と影響タスクを記録します。
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!change.isPending) change.mutate(false);
          }}
        >
          <label className="grid gap-1 text-sm">
            前提の内容
            <Input
              required
              maxLength={240}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              必要日
              <Input
                type="date"
                value={needed}
                onChange={(event) => setNeeded(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              相手
              <Input
                value={contact}
                maxLength={160}
                onChange={(event) => setContact(event.target.value)}
              />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            状態
            <select
              className={selectStyle}
              aria-label="状態"
              value={state}
              onChange={(event) =>
                setState(event.target.value as ScheduleAssumptionInput["state"])
              }
            >
              {Object.entries(states).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <TaskParentSelectField
            projectId={projectId}
            value=""
            label="影響タスクを追加"
            excludedTaskIds={ids}
            onChange={(value) => {
              if (value)
                setIds((previous) => [
                  ...new Set([...previous, Number(value)]),
                ]);
            }}
          />
          {ids.length > 0 && (
            <ul className="flex flex-wrap gap-1">
              {ids.map((id) => (
                <li key={id}>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setIds((previous) =>
                        previous.filter((inner) => inner !== id),
                      )
                    }
                  >
                    {tasks.get(id)?.task_code ?? `#${id}`} ×
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <label className="grid gap-1 text-sm">
            出典種別
            <select
              className={selectStyle}
              aria-label="出典種別"
              value={sourceKind}
              onChange={(event) => {
                setSourceKind(event.target.value as typeof sourceKind);
                setSourceId("");
              }}
            >
              <option value="">出典なし</option>
              <option value="task">タスク</option>
              <option value="requirement">要件</option>
              <option value="document">案件の資料</option>
            </select>
          </label>
          {sourceKind === "task" && (
            <TaskParentSelectField
              projectId={projectId}
              value={sourceId}
              label="出典タスク"
              onChange={setSourceId}
            />
          )}
          {sourceKind === "requirement" && (
            <TaskRequirementSelectField
              projectId={projectId}
              value={sourceId}
              label="出典要件"
              onChange={setSourceId}
            />
          )}
          {sourceKind === "document" && (
            <div className="grid gap-1">
              <Input
                type="search"
                aria-label="案件の資料を検索"
                value={documentSearch}
                onChange={(event) => setDocumentSearch(event.target.value)}
              />
              <select
                aria-label="出典の資料"
                className={selectStyle}
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
              >
                <option value="">出典の資料を選択</option>
                {sourceId &&
                  !documents.data?.items.some(
                    (doc) => String(doc.id) === sourceId,
                  ) && (
                    <option value={sourceId}>選択中の資料 #{sourceId}</option>
                  )}
                {documents.data?.items.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
              {documents.error && (
                <p role="alert" className="text-sm text-destructive">
                  案件の資料を取得できませんでした。
                </p>
              )}
            </div>
          )}
          {change.error && (
            <p role="alert" className="text-sm text-destructive">
              {getApiErrorMessage(change.error)}
            </p>
          )}
          <DialogFooter>
            {row && (
              <Button
                type="button"
                variant={confirmRemove ? "destructive" : "outline"}
                disabled={change.isPending}
                onClick={() =>
                  confirmRemove ? change.mutate(true) : setConfirmRemove(true)
                }
              >
                {confirmRemove ? "前提の削除を確定" : "削除"}
              </Button>
            )}
            <Button
              type="submit"
              disabled={
                change.isPending ||
                !title.trim() ||
                Boolean(sourceKind && !sourceId)
              }
            >
              {change.isPending ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
