"use client";

import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TaskListDraftNotice } from "./task-list-quick-edit";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useTaskOrigin } from "@/hooks/use-task-origin";
import { withListReturn } from "@/lib/navigation/list-return";
import { cn } from "@/lib/utils";
import type { ListTasksProjectsProjectIdTasksGetParams } from "@/lib/api/generated/model";
import { useTasks } from "../../hooks/use-tasks";
import { useTaskTree } from "../../hooks/use-task-tree";
import {
  useBulkUpdateTasks,
  type TaskBulkResult,
  type TaskBulkUpdateValues,
} from "../../hooks/use-bulk-update-tasks";
import {
  taskGridColumnDefinitions,
  type TaskListColumn,
} from "../../lib/task-list-columns";
import { taskGridValue } from "../../lib/task-grid-values";
import { usePlanningPhases } from "../../hooks/use-planning-phases";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { taskQueryHasFilters } from "../../lib/task-tree";
import { TaskBulkActions } from "../pages/controls/task-bulk-actions";
import {
  TaskTreeTable,
  type TaskColumnLayout,
} from "../tables/task-tree-table";
import { TaskListDetailPanel } from "./task-list-detail-panel";
import { useTaskListEditing } from "../../hooks/use-task-list-editing";
import { TaskListEditDialogs } from "./task-list-edit-dialogs";

export function TaskListWorkbench({
  projectId,
  query,
  canUpdate,
  onPageChange,
  navigationGuardRef,
  enabled,
  selectionResetRef,
  columns,
  columnLayout,
  standardDensity,
  renderCreate,
}: {
  projectId: number;
  query: ListTasksProjectsProjectIdTasksGetParams;
  canUpdate: boolean;
  onPageChange: (page: number) => void;
  navigationGuardRef: RefObject<(action: () => void) => void>;
  enabled: boolean;
  selectionResetRef: RefObject<() => void>;
  columns: TaskListColumn[];
  columnLayout: TaskColumnLayout;
  standardDensity: boolean;
  renderCreate: (visibleIds?: number[]) => ReactNode;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const { withOrigin } = useTaskOrigin(projectId);
  const filtered = taskQueryHasFilters(query);
  const rootOnly =
    !filtered && query.parent_task_id == null ? true : query.root_only;
  const {
    tasks,
    total,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  } = useTasks(projectId, { ...query, root_only: rootOnly }, enabled);
  const tree = useTaskTree(
    projectId,
    isPlaceholderData || error ? [] : tasks,
    query,
    filtered,
    enabled && !isLoading && !isPlaceholderData && !error,
  );
  const [activeId, setActiveId] = useUrlFilterState<number | null>(
    "taskSelection",
    null,
  );
  const editor = useTaskListEditing(projectId, activeId);
  useEffect(() => {
    navigationGuardRef.current = editor.guard;
    return () => {
      navigationGuardRef.current = (action) => action();
    };
  }, [editor.guard, navigationGuardRef]);
  const selectionScope = JSON.stringify([enabled, rootOnly, query]);
  const [selection, setSelection] = useState<{
    scope: string;
    ids: number[];
    anchor: number | null;
    cleared: boolean;
  }>({ scope: selectionScope, ids: [], anchor: null, cleared: false });
  if (selection.scope !== selectionScope) {
    setSelection({
      scope: selectionScope,
      ids: [],
      anchor: null,
      cleared: selection.ids.length > 0 || selection.cleared,
    });
  }
  const selectedIds = selection.scope === selectionScope ? selection.ids : [];
  const clearSelection = () =>
    setSelection((current) => ({
      ...current,
      ids: [],
      anchor: null,
      cleared: false,
    }));
  useEffect(() => {
    selectionResetRef.current = () => {
      setSelection((current) => ({
        ...current,
        ids: [],
        anchor: null,
        cleared: current.ids.length > 0 || current.cleared,
      }));
    };
    return () => {
      selectionResetRef.current = () => {};
    };
  }, [selectionResetRef]);
  const [bulkResult, setBulkResult] = useState<TaskBulkResult>();
  const [excludedUnconfirmed, setExcludedUnconfirmed] = useState<number[]>([]);
  const { bulkUpdateTasks, isPending } = useBulkUpdateTasks(projectId);
  const taskRows = tree.rows.filter((row) => row.kind === "task");
  const selectable = taskRows
    .filter((row) => row.source === "match")
    .map((row) => row.task);
  const selected = selectable.filter((task) => selectedIds.includes(task.id));
  const eligibleForBulk = selected.filter(
    (task) => !excludedUnconfirmed.includes(task.id),
  );
  const copied = selected.length ? selected : selectable;
  const phases = usePlanningPhases(projectId);
  const { getTaskUserLabel } = useTaskUserMap(projectId);
  const copyColumns = ["id", "title", ...columns] as const;
  const copyAction = (
    <TableCopyButton
      count={copied.length}
      compactLabel="コピー"
      label={
        selected.length ? "選択したタスクをコピー" : "表示中のタスクをコピー"
      }
      getRows={() => [
        copyColumns.map((column) => taskGridColumnDefinitions[column].label),
        ...copied.map((task) =>
          copyColumns.map((column) =>
            taskGridValue(
              task,
              column,
              getTaskUserLabel,
              (id) => phases.data?.find((phase) => phase.id === id)?.name,
            ),
          ),
        ),
      ]}
    />
  );
  const outside = selectedIds.length - selected.length;
  const contextCount = taskRows.filter((row) => row.source !== "match").length;
  const lastActive = useRef(activeId);
  const region = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const scroll = params.get("taskScroll");
  useEffect(() => {
    if (
      !restored.current &&
      !isLoading &&
      !isPlaceholderData &&
      !tree.parentLoading &&
      !tree.rows.some((row) => row.kind === "loading")
    ) {
      const value = Number(scroll);
      if (scroll && Number.isFinite(value) && value >= 0)
        window.scrollTo({
          top: Math.min(value, 1_000_000),
          behavior: "instant",
        });
      restored.current = true;
    }
  }, [isLoading, isPlaceholderData, tree.parentLoading, tree.rows, scroll]);
  const restoreFocus = () => {
    const target =
      document.querySelector<HTMLButtonElement>(
        `[data-task-quick-trigger="${lastActive.current}"]`,
      ) ??
      document.querySelector<HTMLAnchorElement>(
        `[data-task-select="${lastActive.current}"]`,
      );
    (target ?? region.current)?.focus({ preventScroll: true });
  };
  const closePanel = () => {
    editor.guard(() => {
      lastActive.current = activeId;
      setActiveId(null);
      requestAnimationFrame(restoreFocus);
    });
  };
  const selectTask = (id: number) => {
    if (activeId === id) return;
    editor.guard(() => {
      lastActive.current = id;
      setActiveId(id);
    });
  };
  const check = (id: number, checked: boolean, range = false) => {
    const index = selectable.findIndex((task) => task.id === id);
    if (index < 0) return;
    const anchor = selectable.findIndex((task) => task.id === selection.anchor);
    const targets = new Set(
      range && anchor >= 0
        ? selectable
            .slice(Math.min(anchor, index), Math.max(anchor, index) + 1)
            .map((task) => task.id)
        : [id],
    );
    setSelection((current) => ({
      ...current,
      anchor: !range || anchor < 0 ? id : current.anchor,
      ids: checked
        ? [...new Set([...current.ids, ...targets])]
        : current.ids.filter((value) => !targets.has(value)),
      cleared: false,
    }));
  };
  const checkAll = (checked: boolean) => {
    setSelection((current) => ({
      ...current,
      anchor: null,
      ids: checked
        ? [...new Set([...current.ids, ...selectable.map((task) => task.id)])]
        : current.ids.filter(
            (id) => !selectable.some((task) => task.id === id),
          ),
      cleared: false,
    }));
  };
  const detailHref = (id: number, returnTo: string) =>
    withOrigin(
      withListReturn(`/projects/joined/${projectId}/tasks/${id}`, returnTo),
    );
  const listHref = `/projects/joined/${projectId}/tasks${params.size ? `?${params}` : ""}`;
  const openFull = (id: number) => {
    editor.guard(() => {
      const url = new URL(window.location.href);
      url.searchParams.set("taskScroll", String(Math.round(window.scrollY)));
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
      router.push(detailHref(id, `${url.pathname}${url.search}`));
    });
  };
  const bulkApply = async (values: TaskBulkUpdateValues) => {
    const result = await bulkUpdateTasks(eligibleForBulk, values);
    if (!result) return false;
    setBulkResult(result);
    setExcludedUnconfirmed((current) => [
      ...new Set([...current, ...result.unknown]),
    ]);
    setSelection((current) =>
      current.scope === selectionScope
        ? { ...current, ids: result.failed, anchor: null }
        : current,
    );
    return result.failed.length === 0;
  };
  const busy = isLoading || isPlaceholderData;
  return (
    <div
      className={cn(
        "grid min-w-0 items-start gap-4",
        activeId && "xl:grid-cols-[minmax(0,1fr)_auto]",
      )}
    >
      <div
        ref={region}
        tabIndex={-1}
        aria-label="タスク一覧"
        className="flex min-w-0 flex-col gap-3"
      >
        {!activeId || error ? <TaskListDraftNotice editor={editor} /> : null}
        {canUpdate && !busy && !error ? (
          <TaskBulkActions
            projectId={projectId}
            hideIdle
            selectedCount={selected.length}
            selectionCleared={selection.cleared}
            eligibleCount={eligibleForBulk.length}
            requiresReturnReason={eligibleForBulk.some(
              (task) => task.status !== "returned",
            )}
            isPending={isPending}
            onApply={(values) => bulkApply(values).catch(() => false)}
            onClearSelection={clearSelection}
            copyAction={copyAction}
            feedback={
              isPending ? (
                <MutationFeedback state="pending" label="一括更新を保存中…" />
              ) : (
                bulkResult && (
                  <>
                    <MutationFeedback
                      state={
                        bulkResult.unknown.length
                          ? "unknown"
                          : bulkResult.failed.length
                            ? "error"
                            : "success"
                      }
                      label={`保存済み ${bulkResult.saved.length}件 · 失敗 ${bulkResult.failed.length}件 · 結果不明 ${bulkResult.unknown.length}件`}
                    />
                    {excludedUnconfirmed.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="結果不明のタスクを確認します"
                        onClick={async () => {
                          const verified = await refetch();
                          if (
                            !verified.isError &&
                            window.confirm("更新結果を一覧で照合しましたか？")
                          )
                            setExcludedUnconfirmed([]);
                        }}
                      >
                        一覧を再取得して照合
                      </Button>
                    )}
                  </>
                )
              )
            }
          />
        ) : null}
        {!error && outside > 0 ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            選択中の{outside}
            件は現在の表示範囲外で、一括更新の対象に含めません。
            <Button variant="link" size="sm" onClick={clearSelection}>
              選択解除
            </Button>
          </p>
        ) : null}
        {!error && !busy && (!canUpdate || selected.length === 0) && (
          <div
            role="group"
            aria-label="一覧の表示設定"
            className="@container flex min-h-9 min-w-0 items-center justify-between gap-2"
          >
            <p
              role="status"
              data-task-counts
              className="text-sm text-muted-foreground"
            >
              {filtered
                ? `条件一致 ${total}件 · このページ ${tasks.length}件`
                : `${query.parent_task_id ? "直属の子" : "最上位"} ${total}件`}
              {` · ${contextCount ? `文脈 ${contextCount}行 · ` : ""}表示 ${taskRows.length}行`}
              {isFetching ? " · 更新中" : ""}
            </p>
            {copyAction}
          </div>
        )}
        {error ? (
          <DataLoadError
            error={error}
            resourceName="タスク"
            isRetrying={isFetching}
            onRetry={() => void refetch()}
          />
        ) : null}
        {!error && !busy && tree.parentLoading && (
          <p role="status" className="text-sm text-muted-foreground">
            親の文脈を読み込んでいます…
          </p>
        )}
        {!error && !busy && tree.parentErrors.length > 0 && (
          <DataLoadError
            error={tree.parentErrors[0]?.error}
            isRetrying={tree.parentErrors.some((parent) => parent.isFetching)}
            resourceName="親の文脈"
            onRetry={tree.retryParents}
          />
        )}
        <TaskTreeTable
          projectId={projectId}
          rows={busy || error ? [] : tree.rows}
          expanded={tree.expanded}
          contextIds={tree.state.context}
          filtered={filtered}
          canUpdate={canUpdate}
          selectedIds={selectedIds}
          activeId={activeId}
          columns={columns}
          columnLayout={columnLayout}
          standardDensity={standardDensity}
          sort={query.sort ?? undefined}
          createRow={
            enabled
              ? renderCreate(
                  busy || isFetching || error
                    ? undefined
                    : taskRows.map((row) => row.task.id),
                )
              : null
          }
          detailHref={(id) => detailHref(id, listHref)}
          onNavigate={openFull}
          onSelect={selectTask}
          onToggle={tree.toggle}
          onContext={tree.context}
          onMore={tree.more}
          onRetry={tree.retry}
          onCheck={check}
          onCheckAll={checkAll}
          emptyMessage={
            busy
              ? "タスクを読み込んでいます…"
              : error
                ? "タスクを取得できませんでした。"
                : undefined
          }
        />
        {!error && !busy && (
          <>
            <p className="text-xs text-muted-foreground">
              {filtered
                ? "条件に一致したタスク20件単位。文脈行は一致件数に加算しません。"
                : query.parent_task_id
                  ? "直属の子20件単位。展開した子は別に20件ずつ表示します。"
                  : "最上位・単独20件単位。展開した子は別に20件ずつ表示します。"}
            </p>
            <DataPagination
              page={query.page ?? 1}
              pageSize={20}
              total={total}
              currentCount={tasks.length}
              showCount={false}
              isFetching={isFetching}
              isLoading={false}
              onPageChange={onPageChange}
            />
          </>
        )}
      </div>
      {enabled ? (
        <TaskListDetailPanel
          projectId={projectId}
          taskId={error ? null : activeId}
          inView={taskRows.some((row) => row.task.id === activeId)}
          onSelect={selectTask}
          onClose={closePanel}
          onRestoreFocus={restoreFocus}
          onNavigate={openFull}
          canUpdate={canUpdate}
          editor={editor}
        />
      ) : null}
      {enabled ? (
        <TaskListEditDialogs projectId={projectId} editor={editor} />
      ) : null}
    </div>
  );
}
