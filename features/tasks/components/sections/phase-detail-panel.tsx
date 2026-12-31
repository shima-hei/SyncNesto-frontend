"use client";

import Link from "next/link";
import { usePlanningTaskLink } from "../../hooks/use-planning-task-link";
import {
  phaseTaskPageSizes as pageSizes,
  type PhaseTaskPage,
} from "../../lib/planning-route";
import { useRef, useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { XIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { GridBulkBar } from "@/components/shared/grids/grid-bulk-bar";
import { GridSelectionToolbar } from "@/components/shared/grids/grid-toolbar";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  PhaseAssignment,
  PhaseRead,
  PhaseUpdate,
  PhaseUpdateColor,
} from "@/lib/api/generated/model";
import {
  archivePhaseWithTransferProjectsProjectIdPhasesPhaseIdArchiveWithTransferPost,
  usePreviewPhaseArchiveProjectsProjectIdPhasesPhaseIdArchivePreviewGet,
} from "@/lib/api/generated/phase-transfers/phase-transfers";
import {
  updatePhaseProjectsProjectIdPhasesPhaseIdPatch,
  useListTasksProjectsProjectIdTasksGet,
} from "@/lib/api/generated/tasks/tasks";
import { getConflictCurrent, getConflictFields } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import { invalidateTaskProjectSurfaces } from "../../lib/task-cache";
import { phaseColors } from "../../lib/phase-colors";

import { TaskPhaseCell } from "../shared/task-phase-cell";
import { TaskStatusBadge } from "../shared/task-badges";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import type { PhaseTaskTransfer } from "../../hooks/use-phase-task-transfer";
import { usePhaseResultCheck } from "../../hooks/use-phase-result-check";
import type { PhaseRecoveryJournal } from "../../hooks/use-phase-recovery-journal";
import type {
  PhaseDetailsRecovery,
  PhaseDetailValues,
  PhaseTransferRecovery,
} from "../../lib/phase-action-recovery";
import { toHourInput, parseEstimateHours } from "../../lib/task-estimate";
import { formatEstimateHours, taskPhaseLabel } from "../../lib/task-effort";
import { getTaskStatusLabel } from "../../constants/task-options";
import styles from "./effort-workspace.module.css";

const selectClass = "h-8 w-full rounded-md border bg-background px-2 text-sm";
const phaseTaskColumns = {
  title: { label: "タスク", width: 248, required: true },
  phase: { label: "工程", width: 152 },
  assignee: { label: "担当", width: 130 },
  status: { label: "状態", width: 112 },
  estimated: { label: "見積", width: 98 },
  actual: { label: "実績", width: 98 },
  schedule: { label: "予定期間", width: 212 },
} as const;
type PhaseTaskColumn = keyof typeof phaseTaskColumns;

function destinations(phases: PhaseRead[], from: PhaseAssignment) {
  const options: { key: string; label: string; assignment: PhaseAssignment }[] =
    [
      {
        key: "unclassified",
        label: "未分類",
        assignment: { kind: "unclassified" },
      },
      { key: "shared", label: "共通作業", assignment: { kind: "shared" } },
      ...phases
        .filter((phase) => !phase.archived_at)
        .map((phase) => ({
          key: `phase:${phase.id}`,
          label: phase.name,
          assignment: { kind: "phase" as const, phase_id: phase.id },
        })),
    ];
  return options.filter(
    ({ assignment }) =>
      assignment.kind !== from.kind || assignment.phase_id !== from.phase_id,
  );
}

export function PhaseTaskRows({
  position: { page, pageSize },
  onPositionChange,
  transfer,
  availableWidth,
  active,
  projectId,
  selection,
  phases,
  canUpdate,
}: {
  position: PhaseTaskPage;
  onPositionChange: (position: PhaseTaskPage) => void;
  transfer: PhaseTaskTransfer;
  availableWidth: number;
  active: boolean;
  projectId: number;
  selection: PhaseAssignment;
  phases: PhaseRead[];
  canUpdate: boolean;
}) {
  const setPage = (next: number) => onPositionChange({ page: next, pageSize });
  const [destinationKey, setDestinationKey] = useState("");
  const { getTaskUserLabel } = useTaskUserMap(projectId);
  const list = useListTasksProjectsProjectIdTasksGet(
    projectId,
    {
      phase_scope: selection.kind,
      phase_id: selection.phase_id ?? undefined,
      page,
      page_size: pageSize,
    },
    { query: { enabled: active, retry: false } },
  );
  const rows = active && !list.isError ? (list.data?.items ?? []) : [];
  const rowIds = rows.map(({ id }) => id);
  const taskValues = new Map(
    rows.map((task) => [
      task.id,
      {
        title: [task.title, task.task_code].filter(Boolean).join(" "),
        phase: taskPhaseLabel(task),
        assignee:
          task.assignee_id == null
            ? "担当なし"
            : getTaskUserLabel(task.assignee_id),
        status: getTaskStatusLabel(task.status ?? ""),
        estimated: formatEstimateHours(task.estimated_minutes),
        actual: formatEstimateHours(task.actual_minutes),
        schedule: `${task.start_date ?? "—"} ～ ${task.due_date ?? "—"}`,
      },
    ]),
  );
  const {
    width: viewportWidth,
    elementRef,
    measureRef,
  } = useGridViewportWidth();
  const layout = useOrderedGridColumns<PhaseTaskColumn>(
    projectId,
    "planning-phase-tasks-columns",
    phaseTaskColumns,
    "title",
    "phase",
    { fill: { available: viewportWidth, candidates: ["title"] } },
  );
  const drag = useGridColumnDrag(layout.moveColumn);
  const taskLink = usePlanningTaskLink(
    projectId,
    elementRef,
    `phase:${selection.phase_id ?? selection.kind}`,
    active && list.isSuccess,
    `${selection.phase_id ?? selection.kind}.${page}.${pageSize}`,
  );
  const grid = useTableGrid({
    regionRef: elementRef,
    rows: rowIds,
    columns: layout.visible,
    value: ({ id, column }) => taskValues.get(id)?.[column],
    scope: JSON.stringify([
      projectId,
      selection.kind,
      selection.phase_id,
      page,
      rowIds,
      layout.visible,
    ]),
  });
  const pinned = layout.columns.filter(
    (column) => column.visible && column.fixed,
  );
  const offsets = new Map<PhaseTaskColumn, number>();
  let fixedWidth = 0;
  for (const column of pinned) {
    const width = layout.widths[column.id];
    if (fixedWidth + width > viewportWidth - 120) break;
    offsets.set(column.id, fixedWidth);
    fixedWidth += width;
  }
  const choices = destinations(phases, selection);
  const target = choices.find(({ key }) => key === destinationKey);
  // A refreshed row version invalidates a selection made against the old data.
  const selectionScope = JSON.stringify([
    projectId,
    selection.kind,
    selection.phase_id,
    canUpdate,
    page,
    pageSize,
    rows.map(({ id, version }) => [id, version]),
  ]);
  const checks = useGridRowSelection({ rows: rowIds, scope: selectionScope });
  const selectedTasks = rows
    .filter(({ id }) => checks.checked.has(id))
    .map(({ id, version }) => ({ id, version }));
  const count = canUpdate ? selectedTasks.length : 0;
  const move = useMutation({
    mutationFn: transfer.send,
    retry: false,
    onSuccess: (result) => {
      checks.clear();
      setDestinationKey("");
      if (!result) return;
      setPage(1);
      toast.success(result.moved_count + "件の所属を変更しました。");
    },
  });
  const locked = move.isPending || transfer.busy || !!transfer.uncertain;
  const conflict = move.isError && mutationFailure(move.error) === "conflict";
  function clearSelection() {
    checks.clear();
    setDestinationKey("");
    move.reset();
  }
  return (
    <section
      aria-label="所属タスク"
      className="sticky left-5 min-w-0 space-y-2"
      style={{
        maxWidth: availableWidth ? Math.max(0, availableWidth - 28) : undefined,
      }}
    >
      <GridSelectionToolbar
        selected={count > 0}
        search={
          <>
            <h4 className="shrink-0 font-medium">
              所属タスク{list.data ? " " + list.data.total + "件" : ""}
            </h4>
            <div className="@container min-w-0 flex-1">
              <TableCopyButton
                count={rows.length}
                compactLabel="コピー"
                label="表示中の所属タスクをコピー"
                getRows={() => [
                  layout.visible.map((id) => phaseTaskColumns[id].label),
                  ...rows.map(({ id }) =>
                    layout.visible.map((key) => taskValues.get(id)?.[key]),
                  ),
                ]}
              />
            </div>
          </>
        }
        selection={
          count > 0 && (
            <GridBulkBar
              count={count}
              hideIdle
              label="選択したタスクの所属変更"
            >
              <Popover
                key={selectionScope}
                onOpenChange={(open) => {
                  if (!open) setDestinationKey("");
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={locked}
                  >
                    {move.isPending ? "変更中…" : "所属を変更"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  aria-label="所属の変更"
                  collisionPadding={8}
                >
                  <form
                    className="flex min-w-0 flex-col gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (count > 0 && target && !locked && !conflict)
                        move.mutate({
                          tasks: selectedTasks,
                          destination: target.assignment,
                        });
                    }}
                  >
                    <label className="flex min-w-0 flex-col gap-1">
                      {count}件の移動先
                      <select
                        className="h-8 w-full min-w-0 rounded-md border bg-background px-2"
                        required
                        value={destinationKey}
                        disabled={locked || conflict}
                        onChange={(event) =>
                          setDestinationKey(event.target.value)
                        }
                      >
                        <option value="">移動先を選択</option>
                        {choices.map(({ key, label }) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      size="sm"
                      type="submit"
                      disabled={!target || locked || conflict}
                    >
                      {locked ? "変更中…" : count + "件の所属を変更"}
                    </Button>
                    {conflict ? (
                      <>
                        <MutationFeedback
                          state="conflict"
                          label="所属または版が変更されました。"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            clearSelection();
                            void list.refetch();
                          }}
                        >
                          最新の一覧から選び直す
                        </Button>
                      </>
                    ) : (
                      <FormApiError error={move.error} />
                    )}
                  </form>
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="選択を解除"
                title="選択を解除"
                disabled={locked}
                onClick={() => {
                  const reload = move.isError;
                  clearSelection();
                  if (reload) void list.refetch();
                }}
              >
                <XIcon />
              </Button>
            </GridBulkBar>
          )
        }
      >
        <OrderedGridColumnSettings
          {...layout}
          widthLimited={viewportWidth > 0 && offsets.size < pinned.length}
        />
        {list.data && list.data.total > pageSizes[0] && (
          <label className="inline-flex items-center gap-1 text-xs">
            表示件数
            <select
              aria-label="所属タスクの表示件数"
              className="h-7 rounded-md border bg-background px-1"
              value={pageSize}
              disabled={locked}
              onChange={(event) => {
                clearSelection();
                onPositionChange({
                  page: 1,
                  pageSize: Number(event.target.value),
                });
              }}
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {size}件
                </option>
              ))}
            </select>
          </label>
        )}
      </GridSelectionToolbar>
      {list.isError ? (
        <DataLoadError
          error={list.error}
          resourceName="所属タスク"
          isRetrying={list.isFetching}
          onRetry={() => void list.refetch()}
        />
      ) : null}
      {list.isPending && active ? (
        <p role="status" className="text-sm text-muted-foreground">
          所属タスクを取得中…
        </p>
      ) : null}
      {list.isSuccess && list.data.total === 0 && (
        <p className="text-sm text-muted-foreground">
          所属タスクはありません。
        </p>
      )}
      {active &&
        list.isSuccess &&
        list.data.total > 0 &&
        page > 1 &&
        !rows.length && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span role="status">
              このページに表示できるタスクはありません。
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={locked || list.isFetching}
              onClick={() => {
                clearSelection();
                setPage(1);
              }}
            >
              先頭ページを表示
            </Button>
          </div>
        )}
      <GridCellContextMenu
        className="contents"
        grid={grid}
        columnLabel={(key) => phaseTaskColumns[key].label}
      >
        <GridColumnContextMenu
          {...layout}
          viewport={{
            ...grid.viewport,
            ref: measureRef,
            style: { scrollPaddingInlineStart: fixedWidth },
            className:
              "overflow-auto [&_[data-grid-selected=true]]:bg-accent [&_[data-grid-column]:focus-visible]:outline-ring [&_[data-grid-column]:focus-visible]:-outline-offset-2 [&_[data-grid-column]:focus-visible]:outline-2",
          }}
        >
          <table
            role="grid"
            aria-label="所属タスクの表"
            className={cn(styles.sheet, "table-fixed")}
            style={{
              width: layout.visible.reduce(
                (sum, id) => sum + layout.widths[id],
                0,
              ),
            }}
          >
            <colgroup>
              {layout.visible.map((id) => (
                <col key={id} style={{ width: layout.widths[id] }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {layout.columns
                  .filter((column) => column.visible)
                  .map(({ id, label, canMove }) => (
                    <th
                      scope="col"
                      data-grid-column-header={id}
                      key={id}
                      style={{ insetInlineStart: offsets.get(id) }}
                      {...(canMove ? drag.target(id) : {})}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {canUpdate && id === "title" && (
                          <input
                            type="checkbox"
                            className="size-4 shrink-0 accent-primary"
                            aria-label="表示中の所属タスクをすべて選択"
                            disabled={!rows.length || locked}
                            checked={checks.hasAll}
                            ref={(node) => {
                              if (node)
                                node.indeterminate =
                                  count > 0 && !checks.hasAll;
                            }}
                            onChange={(event) => {
                              checks.selectAll(event.target.checked);
                              move.reset();
                            }}
                          />
                        )}
                        <span
                          className={cn(
                            "block min-w-0 flex-1 truncate",
                            canMove && "cursor-grab",
                          )}
                          {...(canMove ? drag.handle(id, label) : {})}
                        >
                          {label}
                        </span>
                      </div>
                      <GridColumnResizeHandle
                        label={label}
                        width={layout.widths[id]}
                        onPreview={(width) => layout.previewWidth(id, width)}
                        onResize={(width) => layout.onWidth(id, width)}
                        clamp={clampGridColumnWidth}
                        autoSize
                      />
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((task) => (
                <tr key={task.id}>
                  <th
                    scope="row"
                    {...grid.cell(task.id, "title")}
                    className={cn(
                      "truncate",
                      offsets.has("title") && "sticky z-1 bg-background",
                    )}
                    style={{ insetInlineStart: offsets.get("title") }}
                  >
                    <div className="flex items-center gap-2">
                      {canUpdate && (
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 shrink-0 accent-primary"
                          aria-label={`${task.title}を選択`}
                          checked={checks.checked.has(task.id)}
                          disabled={locked || conflict}
                          onChange={(event) => {
                            checks.toggle(
                              task.id,
                              event.target.checked,
                              event.nativeEvent instanceof MouseEvent &&
                                event.nativeEvent.shiftKey,
                            );
                            move.reset();
                          }}
                        />
                      )}
                      <Link
                        data-grid-native-selection=""
                        {...taskLink(task.id)}
                        className="min-w-0 scroll-mt-16 truncate rounded-sm text-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                        title={task.title}
                      >
                        {task.title}{" "}
                        <span className="text-xs text-muted-foreground">
                          {task.task_code}
                        </span>
                      </Link>
                    </div>
                  </th>
                  {layout.visible
                    .filter((id) => id !== "title")
                    .map((id) => (
                      <td
                        key={id}
                        {...grid.cell(task.id, id)}
                        data-number={
                          id === "estimated" || id === "actual" ? "" : undefined
                        }
                        className={cn(
                          "truncate",
                          offsets.has(id) && "sticky z-1 bg-background",
                        )}
                        style={{ insetInlineStart: offsets.get(id) }}
                      >
                        {id === "phase" ? (
                          <TaskPhaseCell
                            task={task}
                            phases={phases}
                            editable={
                              canUpdate && !locked && !selectedTasks.length
                            }
                          />
                        ) : id === "status" ? (
                          <TaskStatusBadge status={task.status} />
                        ) : (
                          taskValues.get(task.id)?.[id]
                        )}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </GridColumnContextMenu>
      </GridCellContextMenu>
      {list.isSuccess && rows.length > 0 && list.data.total > pageSize && (
        <DataPagination
          page={page}
          pageSize={pageSize}
          total={list.data.total}
          currentCount={list.data.items.length}
          isFetching={list.isFetching}
          onPageChange={(next) => {
            if (locked) return;
            clearSelection();
            setPage(next);
          }}
        />
      )}
    </section>
  );
}

export function PhaseDetailPanel({
  projectId,
  selection,
  phase,
  phases,
  canManage,
  canUpdate,
  detailsLocked,
  onDetailsLock,
  journal,
  restored,
  onClose,
}: {
  projectId: number;
  selection: PhaseAssignment;
  phase?: PhaseRead;
  phases: PhaseRead[];
  canManage: boolean;
  canUpdate: boolean;
  detailsLocked: boolean;
  onDetailsLock: (locked: boolean) => void;
  journal: PhaseRecoveryJournal;
  restored?: PhaseDetailsRecovery | PhaseTransferRecovery;
  onClose: () => void;
}) {
  const [archiveOpen, setArchiveOpen] = useState(restored?.kind === "transfer");
  const choices = destinations(phases, selection);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [phase?.id]);
  const label =
    phase?.name ?? (selection.kind === "shared" ? "共通作業" : "未分類");
  return (
    <aside
      aria-label={`${label}の詳細`}
      className={styles.panel + " flex flex-col gap-4"}
    >
      <div className="flex items-center justify-between gap-2">
        <h3
          ref={heading}
          tabIndex={-1}
          className="min-w-0 font-medium wrap-anywhere"
        >
          {label}の{canManage ? "工程設定" : "工程詳細"}
        </h3>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="工程の詳細を閉じる"
          disabled={detailsLocked}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
      {phase &&
        (canManage ? (
          <PhaseDetailsForm
            projectId={projectId}
            phase={phase}
            onLock={onDetailsLock}
            journal={journal}
            restored={restored?.kind === "details" ? restored : undefined}
          />
        ) : (
          <>
            <p className="text-sm">
              工程予備工数　
              {phase.reserve_minutes == null
                ? "未入力"
                : formatEstimateHours(phase.reserve_minutes)}
            </p>
            {phase.description && (
              <p className="text-sm whitespace-pre-wrap wrap-anywhere">
                {phase.description}
              </p>
            )}
          </>
        ))}
      {canManage && canUpdate && phase && !phase.archived_at && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={detailsLocked}
          onClick={() => setArchiveOpen(true)}
        >
          所属を移して無効化
        </Button>
      )}
      {archiveOpen && canManage && canUpdate && phase && (
        <PhaseArchiveDialog
          projectId={projectId}
          phase={phase}
          choices={choices}
          journal={journal}
          restored={restored?.kind === "transfer" ? restored : undefined}
          onClose={() => setArchiveOpen(false)}
          onArchived={onClose}
        />
      )}
    </aside>
  );
}

const detailFields = ["color", "description", "reserve_minutes"] as const;
type PhaseDetailDraft = Omit<
  PhaseDetailValues,
  "reserve_minutes" | "description"
> & {
  description: string;
  reserveHours: string;
};

function phaseDetailValues(phase: PhaseRead): PhaseDetailValues {
  return {
    color: phase.color ?? null,
    description: phase.description ?? null,
    reserve_minutes: phase.reserve_minutes ?? null,
  };
}

function phaseDetailDraft(values: PhaseDetailValues): PhaseDetailDraft {
  return {
    color: values.color,
    description: values.description ?? "",
    reserveHours: toHourInput(values.reserve_minutes),
  };
}

function PhaseDetailsForm({
  projectId,
  phase,
  onLock,
  journal,
  restored,
}: {
  projectId: number;
  phase: PhaseRead;
  onLock: (locked: boolean) => void;
  journal: PhaseRecoveryJournal;
  restored?: PhaseDetailsRecovery;
}) {
  const client = useQueryClient();
  const result = usePhaseResultCheck(projectId);
  const writeLock = useRef(false);
  const entryId = useRef(restored?.id);
  const [awaitingCheck, setAwaitingCheck] = useState(Boolean(restored));
  const [baseline, setBaseline] = useState<
    { version: number; values: PhaseDetailValues } | undefined
  >(() => restored && { version: restored.version, values: restored.original });
  const [draft, setDraft] = useState<PhaseDetailDraft | undefined>(
    () => restored && phaseDetailDraft(restored.requested),
  );
  const [notice, setNotice] = useState<string>();
  const [reviewLatest, setReviewLatest] = useState<PhaseRead>();
  const [reviewOpen, setReviewOpen] = useState(false);
  function clearEntry() {
    if (entryId.current) journal.clear(entryId.current);
    entryId.current = undefined;
  }
  async function complete() {
    await invalidateTaskProjectSurfaces(client, projectId);
    clearEntry();
    setAwaitingCheck(false);
    setBaseline(undefined);
    setDraft(undefined);
    setNotice("工程の詳細を保存しました。");
  }
  const save = useMutation({
    mutationFn: (data: PhaseUpdate) =>
      updatePhaseProjectsProjectIdPhasesPhaseIdPatch(projectId, phase.id, data),
    onSuccess: complete,
    onError: (error) => {
      if (mutationFailure(error) !== "unknown" && !getConflictCurrent(error))
        clearEntry();
    },
    onSettled: () => {
      writeLock.current = false;
    },
  });

  const change = (change: Partial<PhaseDetailDraft>) => {
    setNotice(undefined);
    setBaseline(
      (value) =>
        value ?? { version: phase.version, values: phaseDetailValues(phase) },
    );
    setDraft((current) => ({
      ...phaseDetailDraft(phaseDetailValues(phase)),
      ...current,
      ...change,
    }));
  };
  const latest = reviewLatest ?? getConflictCurrent<PhaseRead>(save.error);
  const unknown =
    awaitingCheck ||
    (save.isError && mutationFailure(save.error) === "unknown");
  const forbidden =
    save.error instanceof ApiError && [401, 403].includes(save.error.status);
  const pending = save.isPending || result.checking;
  const locked = pending || unknown;
  const readOnly = locked || forbidden || Boolean(latest);
  useEffect(() => {
    onLock(locked);
    return () => onLock(false);
  }, [locked, onLock]);
  const reserveHours =
    draft?.reserveHours ?? toHourInput(phase.reserve_minutes);
  const invalidReserve =
    reserveHours.trim() !== "" && parseEstimateHours(reserveHours) === null;
  const original = baseline?.values ?? phaseDetailValues(phase);
  const local = draft
    ? {
        color: draft.color,
        description: draft.description.trim() || null,
        reserve_minutes: parseEstimateHours(draft.reserveHours),
      }
    : original;
  const changed = detailFields.filter((key) => original[key] !== local[key]);
  const patch = Object.fromEntries(changed.map((key) => [key, local[key]]));
  const conflictFields = latest
    ? getConflictFields({ original, local, current: phaseDetailValues(latest) })
    : [];

  function rebase(next: PhaseRead, values: PhaseDetailValues) {
    setBaseline({ version: next.version, values: phaseDetailValues(next) });
    setDraft(phaseDetailDraft(values));
    setReviewLatest(undefined);
    setReviewOpen(false);
    setAwaitingCheck(false);
    save.reset();
    setNotice(
      "現在の値を確認しました。反映する内容を確認して保存してください。",
    );
  }

  function reconcile(next: PhaseRead) {
    if (!baseline || next.version < baseline.version)
      throw new Error("工程を確認できませんでした。");
    const current = phaseDetailValues(next);
    if (changed.every((key) => current[key] === local[key])) {
      return complete().then(() => save.reset());
    }
    if (getConflictFields({ original, local, current }).length) {
      setReviewLatest(next);
      setAwaitingCheck(false);
      save.reset();
      return;
    }
    rebase(next, { ...current, ...patch });
  }
  return (
    <form
      data-phase-dirty={!!draft && (invalidReserve || changed.length > 0)}
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          !baseline ||
          !changed.length ||
          invalidReserve ||
          readOnly ||
          writeLock.current
        )
          return;
        writeLock.current = true;
        const id = crypto.randomUUID();
        entryId.current = id;
        journal.store({
          kind: "details",
          id,
          phaseId: phase.id,
          label: phase.name,
          version: baseline.version,
          original,
          requested: local,
        });
        setNotice(undefined);
        save.mutate({ version: baseline.version, ...patch });
      }}
    >
      <fieldset disabled={readOnly}>
        <legend className="mb-2 text-sm">識別色</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["", "指定なし"],
            ...Object.entries(phaseColors).map(([k, v]) => [k, v.label]),
          ].map(([key, label]) => {
            const checked =
              (draft ? draft.color : phase.color) === key ||
              (!key && !(draft ? draft.color : phase.color));
            return (
              <label
                key={key}
                title={label}
                className="relative cursor-pointer"
              >
                <input
                  type="radio"
                  className="peer sr-only"
                  name="phase-color"
                  aria-label={label}
                  checked={checked}
                  onChange={() =>
                    change({ color: (key || null) as PhaseUpdateColor })
                  }
                />
                <span
                  className={`flex size-8 items-center justify-center rounded-md border peer-focus-visible:outline-2 peer-checked:ring-2 peer-checked:ring-offset-1 ${key ? phaseColors[key as keyof typeof phaseColors].className : "bg-muted"}`}
                >
                  {checked && <CheckIcon size={16} />}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <label className="grid gap-1 text-sm">
        工程予備工数（h）
        <Input
          type="number"
          step="any"
          min="0"
          max={toHourInput(2147483647)}
          placeholder="未入力"
          value={reserveHours}
          aria-invalid={invalidReserve}
          disabled={readOnly}
          onChange={(event) => change({ reserveHours: event.target.value })}
        />
        <span className="text-xs text-muted-foreground">
          タスク見積とは別枠で確保する時間です。
        </span>
      </label>
      <label className="grid gap-1 text-sm">
        工程の説明
        <Textarea
          value={draft?.description ?? phase.description ?? ""}
          maxLength={2000}
          onChange={(event) => change({ description: event.target.value })}
          disabled={readOnly}
        />
      </label>
      {draft && (
        <Button
          type="submit"
          size="sm"
          disabled={readOnly || invalidReserve || !changed.length}
        >
          工程の詳細を保存
        </Button>
      )}
      <MutationFeedback
        state={
          pending
            ? "pending"
            : unknown
              ? "unknown"
              : latest
                ? "conflict"
                : forbidden
                  ? "readonly"
                  : changed.length
                    ? "dirty"
                    : notice
                      ? "success"
                      : "idle"
        }
        label={
          result.checking
            ? "現在の値を確認中…"
            : pending || unknown || latest || forbidden
              ? undefined
              : notice
        }
      />
      {unknown && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={result.checking}
          onClick={() => void result.check(phase.id, reconcile)}
        >
          保存結果を確認
        </Button>
      )}
      {latest && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setReviewOpen(true)}
        >
          最新の内容と比較
        </Button>
      )}
      {reviewOpen && latest && (
        <ConflictResolutionDialog
          open
          fields={conflictFields}
          localValues={{ ...phaseDetailValues(latest), ...patch }}
          currentValues={phaseDetailValues(latest)}
          fieldLabels={{
            color: "識別色",
            description: "工程の説明",
            reserve_minutes: "工程予備工数（分）",
          }}
          submitLabel="入力に反映"
          description="項目ごとに反映する内容を選び、保存前に確認します。"
          onOpenChange={setReviewOpen}
          onResolve={(values) => rebase(latest, values)}
        />
      )}
      {result.failed && unknown && (
        <p role="alert" className="text-sm text-destructive">
          現在の値を確認できませんでした。入力を保持しています。
        </p>
      )}
      {!unknown && !latest && <FormApiError error={save.error} />}
    </form>
  );
}

function PhaseArchiveDialog({
  projectId,
  phase,
  choices,
  journal,
  restored,
  onClose,
  onArchived,
}: {
  projectId: number;
  phase: PhaseRead;
  choices: ReturnType<typeof destinations>;
  journal: PhaseRecoveryJournal;
  restored?: PhaseTransferRecovery;
  onClose: () => void;
  onArchived: () => void;
}) {
  const client = useQueryClient();
  const result = usePhaseResultCheck(projectId);
  const writeLock = useRef(false);
  const entryId = useRef(restored?.id);
  const [awaitingCheck, setAwaitingCheck] = useState(Boolean(restored));
  const [destinationKey, setDestinationKey] = useState(
    restored?.destinationKey ?? "",
  );
  const [checkedArchived, setCheckedArchived] = useState<PhaseRead>();
  const [reviewedPreview, setReviewedPreview] = useState(false);
  const preview =
    usePreviewPhaseArchiveProjectsProjectIdPhasesPhaseIdArchivePreviewGet(
      projectId,
      phase.id,
      {
        query: {
          retry: false,
          refetchOnMount: "always",
          enabled: !checkedArchived && !awaitingCheck,
        },
      },
    );
  const destinationChoice = choices.find(({ key }) => key === destinationKey);
  function clearEntry() {
    if (entryId.current) journal.clear(entryId.current);
    entryId.current = undefined;
  }
  const archive = useMutation({
    mutationFn: ({
      target,
      snapshot,
    }: {
      target: PhaseAssignment;
      snapshot: string;
    }) =>
      archivePhaseWithTransferProjectsProjectIdPhasesPhaseIdArchiveWithTransferPost(
        projectId,
        phase.id,
        { destination: target, snapshot },
      ),
    onSuccess: async ({ moved_count }) => {
      await invalidateTaskProjectSurfaces(client, projectId, {
        includeBoard: true,
      });
      clearEntry();
      toast.success(`「${phase.name}」を無効化しました。移動 ${moved_count}件`);
      onArchived();
    },
    onError: (error) => {
      if (mutationFailure(error) !== "unknown") clearEntry();
    },
    onSettled: () => {
      writeLock.current = false;
    },
  });
  const unknown =
    awaitingCheck ||
    (archive.isError && mutationFailure(archive.error) === "unknown");
  const forbidden =
    archive.error instanceof ApiError &&
    [401, 403].includes(archive.error.status);
  const busy = archive.isPending || result.checking;
  const cannotClose = busy || unknown;
  const stable = preview.isSuccess && !preview.isFetching;
  async function reconcile(latest: PhaseRead) {
    if (latest.archived_at) {
      await invalidateTaskProjectSurfaces(client, projectId, {
        includeBoard: true,
      });
      setCheckedArchived(latest);
      clearEntry();
    } else {
      const refreshed = await preview.refetch();
      if (refreshed.isError) throw refreshed.error;
      setReviewedPreview(true);
    }
    setAwaitingCheck(false);
    archive.reset();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !cannotClose) (checkedArchived ? onArchived : onClose)();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>工程「{phase.name}」を無効化</DialogTitle>
          <DialogDescription>
            {checkedArchived
              ? "現在の工程と所属を確認しました。"
              : unknown
                ? "応答を受け取れなかったため、現在の状態を確認してください。"
                : stable
                  ? `移動対象 ${preview.data.task_count}件`
                  : "所属タスクを確認しています。"}
          </DialogDescription>
        </DialogHeader>
        {preview.isError && !checkedArchived && !unknown && (
          <DataLoadError
            error={preview.error}
            resourceName="移動対象"
            isRetrying={preview.isFetching}
            onRetry={() => void preview.refetch()}
          />
        )}
        {unknown && restored && (
          <p className="text-sm text-muted-foreground">
            前回の移動対象 {restored.taskCount}件
            {destinationChoice && ` · 移動先 ${destinationChoice.label}`}
          </p>
        )}
        {checkedArchived ? (
          <div className="space-y-2">
            <MutationFeedback
              state="success"
              label="工程の無効化を確認しました。"
            />
            <p className="text-sm text-muted-foreground">
              {checkedArchived.task_count
                ? `この工程に所属するタスクが${checkedArchived.task_count}件あります。`
                : "この工程に所属するタスクはありません。"}
              {destinationKey ? "移動先で対象タスクの所属を確認できます。" : ""}
            </p>
            <Button type="button" size="sm" onClick={onArchived}>
              閉じる
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                !stable ||
                busy ||
                unknown ||
                archive.isError ||
                writeLock.current
              )
                return;
              const target = preview.data.task_count
                ? destinationChoice?.assignment
                : { kind: "unclassified" as const };
              if (target) {
                writeLock.current = true;
                const id = crypto.randomUUID();
                entryId.current = id;
                journal.store({
                  kind: "transfer",
                  id,
                  phaseId: phase.id,
                  label: phase.name,
                  destinationKey,
                  taskCount: preview.data.task_count,
                });
                setReviewedPreview(false);
                archive.mutate({ target, snapshot: preview.data.snapshot });
              }
            }}
          >
            {stable && preview.data.task_count > 0 && (
              <label className="grid gap-1 text-sm">
                タスクの移動先
                <select
                  className={selectClass}
                  value={destinationKey}
                  onChange={(event) => setDestinationKey(event.target.value)}
                  required
                  disabled={busy || unknown || forbidden}
                >
                  <option value="">移動先を選択</option>
                  {choices.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <MutationFeedback
              state={
                busy
                  ? "pending"
                  : unknown
                    ? "unknown"
                    : forbidden
                      ? "readonly"
                      : reviewedPreview
                        ? "dirty"
                        : "idle"
              }
              label={
                result.checking
                  ? "現在の状態を確認中…"
                  : reviewedPreview && !busy && !unknown
                    ? "現在の移動対象を確認してください。"
                    : undefined
              }
            />
            {result.failed && unknown && (
              <p role="alert" className="text-sm text-destructive">
                現在の状態を確認できませんでした。もう一度確認してください。
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cannotClose}
                onClick={onClose}
              >
                キャンセル
              </Button>
              {unknown ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={result.checking}
                  onClick={() => void result.check(phase.id, reconcile)}
                >
                  保存結果を確認
                </Button>
              ) : (
                archive.isError &&
                !forbidden && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      archive.reset();
                      void preview.refetch();
                    }}
                  >
                    移動対象を再確認
                  </Button>
                )
              )}
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  !stable ||
                  (Boolean(preview.data?.task_count) && !destinationChoice) ||
                  busy ||
                  unknown ||
                  archive.isError
                }
              >
                無効化する
              </Button>
            </div>
            {!unknown && <FormApiError error={archive.error} />}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
