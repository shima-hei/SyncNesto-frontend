"use client";

import { phaseVisibility } from "@/features/tasks/lib/planning-view";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FolderPlusIcon,
  PlusIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  Settings2Icon,
  LayersIcon,
  ClipboardListIcon,
  Clock3Icon,
  TimerIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { GridContextMenuItem } from "@/components/shared/grids/grid-context-menu";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import {
  useUrlFilterState,
  useViewDetailHref,
} from "@/hooks/use-url-filter-state";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import {
  useTableGrid,
  type GridValue,
} from "@/components/shared/grids/use-table-grid";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import type { CellExit } from "../shared/planning-cell-input";
import { Button } from "@/components/ui/button";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type {
  PhaseAssignment,
  PhaseListItem,
  PhaseRead,
  TaskRead,
} from "@/lib/api/generated/model";
import {
  createPhaseProjectsProjectIdPhasesPost,
  updatePhaseProjectsProjectIdPhasesPhaseIdPatch,
} from "@/lib/api/generated/tasks/tasks";

import type { usePlanningPhases } from "../../hooks/use-planning-phases";
import { usePhaseTaskPages } from "../../hooks/use-phase-task-pages";
import { phaseTaskPageSizes } from "../../lib/planning-route";
import type { TaskPlanningController } from "../../hooks/use-task-planning";
import { useGanttOrder } from "../../hooks/use-gantt-order";
import { invalidateTaskProjectSurfaces } from "../../lib/task-cache";
import {
  sumMeasure,
  groupEffortTasks,
  phaseKey,
} from "../../lib/effort-workspace";
import { measureNote, measureValue } from "./effort-controls";
import styles from "./effort-workspace.module.css";
import { formatEstimateHours } from "../../lib/task-effort";
import {
  readPhaseNameSaves,
  type PhaseNameSave,
} from "../../lib/phase-name-save";
import { phaseColors } from "../../lib/phase-colors";
import { GANTT_ORDER_ROW, GanttOrderHandle } from "../gantt/gantt-order-handle";
import { PlanningPlacementDialog } from "./planning-placement-dialog";
import { PhaseEditor } from "./task-phase-dialog";
import { PhaseDetailPanel, PhaseTaskRows } from "./phase-detail-panel";
import { PlanningPhaseNameInput } from "./planning-phase-name-input";
import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import { usePhaseTaskTransfer } from "../../hooks/use-phase-task-transfer";
import { usePhaseRecoveryJournal } from "../../hooks/use-phase-recovery-journal";
import type {
  PhaseDetailsRecovery,
  PhaseEditorRecovery,
  PhaseIdentity,
  PhaseRecovery,
  PhaseTransferRecovery,
} from "../../lib/phase-action-recovery";
import { PhaseRecoveryList } from "./phase-recovery-list";

type PhaseEditorKey = number | "new";
type PhaseNameEditor = {
  phase: PhaseRead | null;
  restoredSave?: PhaseNameSave;
};

const phaseColumns = {
  name: { label: "工程", width: 220, required: true },
  taskCount: { label: "タスク", width: 82 },
  estimated: { label: "タスク見積", width: 112 },
  reserve: { label: "工程予備", width: 104 },
  actual: { label: "実績", width: 105 },
  completed: { label: "完了 / 全件", width: 112 },
} as const;
type PhaseColumn = keyof typeof phaseColumns;
const phaseActionsWidth = 176;

const specialGroups = [
  ["shared", "共通作業"],
  ["unclassified", "未分類"],
] as const;
const phaseNameControls = {
  activateControl: "[data-phase-toggle]",
  editControl: "input",
};

export function PlanningPhaseActions({
  active,
  projectId,
  userId,
  phases,
  tasks,
  canManage,
  canCreate,
  canUpdate,
  planning,
}: {
  active: boolean;
  projectId: number;
  userId?: number;
  phases: ReturnType<typeof usePlanningPhases>;
  tasks: TaskRead[] | undefined;
  canManage: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  planning: TaskPlanningController;
}) {
  const client = useQueryClient();
  const order = useGanttOrder(projectId);
  const transfer = usePhaseTaskTransfer(projectId, canUpdate);
  const journal = usePhaseRecoveryJournal(projectId, canManage);
  const [nameEditors, setNameEditors] = useState<
    Map<PhaseEditorKey, PhaseNameEditor>
  >(() => new Map());
  const [archiveTarget, setArchiveTarget] = useState<{
    phase: (PhaseIdentity & { task_count?: number }) | null;
    action: "edit" | "archive" | "restore";
    restored?: PhaseEditorRecovery;
  }>();
  const [archiveFilter, setArchiveFilter] = useUrlFilterState(
    "phaseArchived",
    "",
  );
  const showArchived = archiveFilter === "1";
  const [selectedPhase, setSelectedPhase] = useState<PhaseAssignment>();
  const [restoredDetail, setRestoredDetail] = useState<
    PhaseDetailsRecovery | PhaseTransferRecovery
  >();
  const [detailsLocked, setDetailsLocked] = useState(false);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [newPhaseId, setNewPhaseId] = useState<number>();
  const [result, setResult] = useState<{ message: string; task?: TaskRead }>();
  const createTrigger = useRef<HTMLButtonElement>(null);
  const placementTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const archiveTrigger = useRef<HTMLButtonElement>(null);
  const detailsTrigger = useRef<HTMLElement>(null);
  const region = useRef<HTMLElement>(null);
  const [linkedId, setLinkedId] = useUrlFilterState<number | null>(
    "phaseDetail",
    null,
  );
  const phaseHref = useViewDetailHref("phaseDetail");

  const nameFocus = useRef<{
    editor: Element | null;
    key: PhaseEditorKey;
    next?: number;
  } | null>(null);
  const lastOperation = useRef(0);
  const { storageKey } = usePhaseNameRecovery(
    projectId,
    userId,
    active,
    canManage,
    phases,
    setNameEditors,
  );
  useLayoutEffect(() => {
    const request = nameFocus.current;
    if (!request || nameEditors.has(request.key)) return;
    nameFocus.current = null;
    const active = document.activeElement;
    if (active !== document.body && !request.editor?.contains(active)) return;
    const target = request.next
      ? document.querySelector<HTMLElement>(
          `[data-phase-name-editor="${request.next}"] input`,
        )
      : request.key === "new"
        ? createTrigger.current
        : document.querySelector<HTMLElement>(
            `[data-rename-phase="${request.key}"]`,
          );
    (target ?? heading.current)?.focus({ preventScroll: true });
  }, [nameEditors]);
  const placedTask = result?.task;
  const allPhases = phases.data ?? [];
  const newNameEditor = nameEditors.get("new");
  const { activePhases, visiblePhases } = phaseVisibility(
    allPhases,
    showArchived,
    nameEditors,
  );
  const linkedPhase =
    active && linkedId
      ? allPhases.find((phase) => phase.id === linkedId)
      : undefined;
  // The URL identifies a read-only detail. Only the explicit settings action may open a form.
  const openPhase: PhaseAssignment | undefined =
    selectedPhase ??
    (linkedPhase && { kind: "phase", phase_id: linkedPhase.id });
  const selectedPhaseDetails = allPhases.find(
    (phase) => phase.id === openPhase?.phase_id,
  );
  function mayChangeDetails() {
    if (detailsLocked) return false;
    return (
      !region.current?.querySelector('[data-phase-dirty="true"]') ||
      window.confirm("工程設定の未保存の入力を破棄して移動しますか？")
    );
  }
  function showReadOnly(event: { preventDefault: () => void }, id: number) {
    if (!mayChangeDetails()) {
      event.preventDefault();
      return;
    }
    detailsTrigger.current =
      region.current?.querySelector<HTMLElement>(
        '[data-phase-link="' + id + '"]',
      ) ?? null;
    setSelectedPhase(undefined);
    setRestoredDetail(undefined);
  }
  const closeDetails = () => {
    if (!mayChangeDetails()) return;
    if (linkedId) setLinkedId(null);
    setSelectedPhase(undefined);
    setRestoredDetail(undefined);
    requestAnimationFrame(() => {
      (detailsTrigger.current?.isConnected
        ? detailsTrigger.current
        : heading.current
      )?.focus({ preventScroll: true });
    });
  };

  const recoveryFor = (phaseId: number | null) =>
    journal.entries.find((entry) => entry.phaseId === phaseId);
  const recoverable = journal.entries.filter(
    ({ phaseId }) =>
      phaseId !== selectedPhase?.phase_id &&
      phaseId !==
        (archiveTarget ? (archiveTarget.phase?.id ?? null) : undefined),
  );
  function resumeRecovery(entry: PhaseRecovery, trigger: HTMLButtonElement) {
    if (entry.kind === "editor") {
      archiveTrigger.current = trigger;
      setArchiveTarget({
        phase: entry.previous,
        action: entry.action,
        restored: entry,
      });
      return;
    }
    if (entry.kind === "transfer" && (!canUpdate || planning.pendingDraft))
      return;
    if (!allPhases.some(({ id }) => id === entry.phaseId)) return;
    if (!mayChangeDetails()) return;
    if (linkedId) setLinkedId(null);
    detailsTrigger.current = trigger;
    setRestoredDetail(entry);
    setSelectedPhase({ kind: "phase", phase_id: entry.phaseId });
  }
  const { pages: expanded, change: changePanel } = usePhaseTaskPages(projectId);
  const groups = groupEffortTasks(tasks ?? [], phaseKey);
  const toggle = (key: string) =>
    changePanel(
      key,
      expanded.has(key)
        ? undefined
        : { page: 1, pageSize: phaseTaskPageSizes[0] },
    );
  const metric = (members: TaskRead[], key: "estimated" | "actual") => {
    const total = sumMeasure(members, key);
    return (
      <span title={measureNote(total)}>
        {tasks ? measureValue(total) : "—"}
        {total.entered > 0 && measureNote(total) && (
          <small className="block text-muted-foreground">
            {measureNote(total)}
          </small>
        )}
      </span>
    );
  };
  const metricLabel = (members: TaskRead[], key: "estimated" | "actual") =>
    tasks ? measureValue(sumMeasure(members, key)) : "—";
  const reserveLabel = (phase: PhaseRead) =>
    phase.reserve_minutes == null
      ? "未入力"
      : formatEstimateHours(phase.reserve_minutes);
  const completionLabel = (phase: PhaseListItem) =>
    phase.completed_task_count === undefined
      ? "—"
      : `${phase.completed_task_count} / ${phase.task_count ?? 0}`;
  const groupCompletionLabel = (members: TaskRead[]) =>
    members.length
      ? `${members.filter((task) => task.status === "done").length} / ${members.length}`
      : "—";
  const phaseValues = new Map<string, Record<PhaseColumn, GridValue>>([
    ...(active ? visiblePhases : []).map((phase) => {
      const members = groups.get(String(phase.id)) ?? [];
      return [
        `phase:${phase.id}`,
        {
          name: phase.name,
          taskCount: phase.task_count,
          estimated: metricLabel(members, "estimated"),
          reserve: reserveLabel(phase),
          actual: metricLabel(members, "actual"),
          completed: completionLabel(phase),
        },
      ] as const;
    }),
    ...(active ? specialGroups : []).map(([key, label]) => {
      const members = groups.get(key) ?? [];
      return [
        `phase:${key}`,
        {
          name: label,
          taskCount: tasks ? members.length : "—",
          estimated: metricLabel(members, "estimated"),
          reserve: "—",
          actual: metricLabel(members, "actual"),
          completed: groupCompletionLabel(members),
        },
      ] as const;
    }),
  ]);
  const phaseIds = Array.from(phaseValues.keys());
  const {
    width: viewportWidth,
    elementRef,
    measureRef,
  } = useGridViewportWidth();
  const layout = useOrderedGridColumns<PhaseColumn>(
    projectId,
    "planning-phases-columns",
    phaseColumns,
    "name",
    "taskCount",
    {
      fill: {
        available: viewportWidth - phaseActionsWidth,
        candidates: ["name"],
      },
    },
  );
  const drag = useGridColumnDrag(layout.moveColumn);
  const grid = useTableGrid({
    regionRef: elementRef,
    rows: phaseIds,
    selectOnClick: ({ id, column }) =>
      column !== "name" ||
      !/^phase:\d+$/.test(id) ||
      !canRename(Number(id.slice(6))),
    columns: layout.visible,
    value: ({ id, column }) => phaseValues.get(id)?.[column],
    scope: JSON.stringify([
      projectId,
      active,
      showArchived,
      phaseIds,
      layout.visible,
    ]),
  });
  const pinned = layout.columns.filter(
    (column) => column.visible && column.fixed,
  );
  const offsets = new Map<PhaseColumn, number>();
  let fixedWidth = 0;
  for (const column of pinned) {
    const width = layout.widths[column.id];
    if (fixedWidth + width > viewportWidth - 120) break;
    offsets.set(column.id, fixedWidth);
    fixedWidth += width;
  }
  const cellPosition = (column: PhaseColumn) => ({
    insetInlineStart: offsets.get(column),
  });
  const cellClass = (column: PhaseColumn) =>
    cn(
      "text-right tabular-nums",
      offsets.has(column) && "sticky z-1 bg-background",
    );
  const taskRows = (key: string, selection: PhaseAssignment) => {
    const position = expanded.get(key);
    return (
      position && (
        <TableRow>
          <TableCell
            colSpan={layout.visible.length + 1}
            className="bg-muted/20 p-2 pl-5 whitespace-normal"
          >
            <PhaseTaskRows
              position={position}
              onPositionChange={(next) => changePanel(key, next)}
              transfer={transfer}
              availableWidth={viewportWidth}
              active={active}
              projectId={projectId}
              selection={selection}
              phases={allPhases}
              canUpdate={canUpdate && !planning.pendingDraft}
            />
          </TableCell>
        </TableRow>
      )
    );
  };
  const announceName = async (
    phase: PhaseRead,
    creating: boolean,
    operation: number,
    reconciled = false,
  ) => {
    await invalidateTaskProjectSurfaces(client, projectId);
    if (creating) setNewPhaseId(phase.id);
    if (operation === lastOperation.current) {
      setResult({
        message: reconciled
          ? creating
            ? `同じ名前の工程「${phase.name}」を確認しました。`
            : `工程「${phase.name}」の保存を確認しました。`
          : `工程「${phase.name}」を${creating ? "追加" : "更新"}しました。`,
      });
    }
  };
  const saveName = async (name: string, phase: PhaseRead | null) => {
    const operation = ++lastOperation.current;
    const saved = phase
      ? await updatePhaseProjectsProjectIdPhasesPhaseIdPatch(
          projectId,
          phase.id,
          { version: phase.version, name },
        )
      : await createPhaseProjectsProjectIdPhasesPost(projectId, {
          name,
          sort_order:
            allPhases.reduce(
              (last, row) => Math.max(last, row.sort_order),
              -1,
            ) + 1,
        });
    await announceName(saved, !phase, operation);
  };
  const canPlace =
    canUpdate &&
    Boolean(phases.data) &&
    !phases.isError &&
    Boolean(tasks?.length);

  const editName = (phase: PhaseRead | null) => {
    const key = phase?.id ?? "new";
    setNameEditors((current) =>
      current.has(key) ? current : new Map(current).set(key, { phase }),
    );
  };
  function canRename(id: number) {
    return (
      canManage &&
      !nameEditors.has(id) &&
      !recoveryFor(id) &&
      selectedPhase?.phase_id !== id &&
      !order.isPending
    );
  }
  const nameForm = (edit: PhaseNameEditor) => {
    const { phase, restoredSave } = edit;
    const key = phase?.id ?? "new";
    const adjacent = (backwards: boolean) =>
      phase
        ? visiblePhases[
            visiblePhases.findIndex((p) => p.id === phase.id) +
              (backwards ? -1 : 1)
          ]
        : undefined;
    function exit(how: CellExit) {
      const editor = document.querySelector(
        `[data-phase-name-editor="${key}"]`,
      );
      const hadFocus =
        document.activeElement === document.body ||
        Boolean(editor?.contains(document.activeElement));
      const next =
        hadFocus && (how === "next" || how === "previous")
          ? adjacent(how === "previous")
          : undefined;
      if (hadFocus && how !== "blur") {
        nameFocus.current = { editor, key, next: next?.id };
      }
      setNameEditors((current) => {
        if (current.get(key) !== edit) return current;
        const remaining = new Map(current);
        remaining.delete(key);
        if (next && !remaining.has(next.id))
          remaining.set(next.id, { phase: next });
        return remaining;
      });
    }
    return (
      <div key={key} data-phase-name-editor={key} className="min-w-0 flex-1">
        <PlanningPhaseNameInput
          projectId={projectId}
          phase={phase}
          existingIds={allPhases.map(({ id }) => id)}
          storageKey={storageKey}
          restoredSave={restoredSave}
          onTab={(backwards) => {
            const next = adjacent(backwards);
            return Boolean(next && next.id !== selectedPhase?.phase_id);
          }}
          onExit={exit}
          onSave={saveName}
          onConfirmed={(saved, creating) =>
            announceName(saved, creating, ++lastOperation.current, true)
          }
        />
      </div>
    );
  };
  return (
    <section
      ref={region}
      aria-label="工程管理"
      className={styles.workspace + " flex min-w-0 flex-col gap-3"}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 ref={heading} tabIndex={-1} className="text-sm font-medium">
          工程一覧
        </h2>
        {!!transfer.uncertain && (
          <div className="flex flex-wrap items-center gap-2">
            <MutationFeedback
              state={transfer.busy ? "pending" : "unknown"}
              label={
                transfer.busy
                  ? "所属を確認中…"
                  : transfer.uncertain + "件の所属変更の結果が不明です。"
              }
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={transfer.busy}
              onClick={() => void transfer.check()}
            >
              所属の変更結果を確認
            </Button>
          </div>
        )}
        {phases.isPending ? (
          <span role="status" className="text-sm text-muted-foreground">
            工程を取得中…
          </span>
        ) : null}
        {phases.data && !phases.isError ? (
          <p className="text-sm text-muted-foreground">
            {activePhases.length
              ? `有効な工程 ${activePhases.length}件`
              : "有効な工程はありません"}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {phases.isSuccess && (
            <OrderedGridColumnSettings
              {...layout}
              widthLimited={viewportWidth > 0 && offsets.size < pinned.length}
            />
          )}
          {phases.isSuccess && (
            <TableCopyButton
              count={visiblePhases.length}
              label="表示中の工程をコピー"
              getRows={() => [
                [
                  "工程名",
                  "状態",
                  "説明",
                  "タスク件数",
                  "見積工数（分）",
                  "実績工数（分）",
                ],
                ...visiblePhases.map((phase) => {
                  const members = groups.get(String(phase.id)) ?? [];
                  const estimated = sumMeasure(members, "estimated");
                  const actual = sumMeasure(members, "actual");
                  return [
                    phase.name,
                    phase.archived_at ? "アーカイブ済み" : "有効",
                    phase.description,
                    tasks ? members.length : phase.task_count,
                    estimated.entered ? estimated.minutes : null,
                    actual.entered ? actual.minutes : null,
                  ];
                }),
              ]}
            />
          )}
          {canManage ? (
            <Button
              ref={createTrigger}
              type="button"
              size="sm"
              disabled={
                !phases.isSuccess ||
                nameEditors.has("new") ||
                order.isPending ||
                Boolean(recoveryFor(null))
              }
              onClick={() => editName(null)}
            >
              <PlusIcon data-icon="inline-start" />
              {phases.data?.length === 0 ? "最初の工程を追加" : "工程を追加"}
            </Button>
          ) : null}
          {canCreate ? (
            <Button asChild type="button" variant="outline" size="sm">
              <Link href={`/projects/joined/${projectId}/tasks`}>
                タスク一覧で登録
              </Link>
            </Button>
          ) : null}
          {canUpdate ? (
            <Button
              ref={placementTrigger}
              type="button"
              size="sm"
              variant="outline"
              disabled={!canPlace}
              onClick={() => setPlacementOpen(true)}
            >
              <FolderPlusIcon data-icon="inline-start" />
              タスクを検索して移動
            </Button>
          ) : null}
        </div>
      </div>
      <PhaseRecoveryList
        entries={recoverable}
        onResume={resumeRecovery}
        isDisabled={(entry) =>
          !phases.data ||
          detailsLocked ||
          Boolean(archiveTarget) ||
          (entry.kind === "transfer" &&
            (!canUpdate || Boolean(planning.pendingDraft)))
        }
      />
      {phases.isError ? (
        <DataLoadError
          error={phases.error}
          resourceName="工程"
          isRetrying={phases.isFetching}
          onRetry={() => void phases.refetch()}
        />
      ) : null}
      {phases.data && (
        <>
          <PhaseTotals
            activePhases={activePhases}
            tasks={tasks}
            metric={metric}
          />
          <div className={styles.split}>
            <div className={styles.gridArea + " min-w-0"}>
              <GridCellContextMenu
                className="contents"
                grid={grid}
                columnLabel={(key) => phaseColumns[key].label}
                beforeCopy={({ address }) => {
                  if (address.column !== "name") return;
                  const phase = visiblePhases.find(
                    (item) => address.id === "phase:" + item.id,
                  );
                  return (
                    phase && (
                      <>
                        <GridContextMenuItem asChild>
                          <Link
                            href={phaseHref(phase.id)}
                            prefetch={false}
                            scroll={false}
                            onNavigate={(event) =>
                              showReadOnly(event, phase.id)
                            }
                          >
                            詳細を開く
                          </Link>
                        </GridContextMenuItem>
                        {canRename(phase.id) && (
                          <GridContextMenuItem
                            afterClose
                            onSelect={() => editName(phase)}
                          >
                            名称を変更
                          </GridContextMenuItem>
                        )}
                      </>
                    )
                  );
                }}
              >
                <GridColumnContextMenu
                  {...layout}
                  viewport={{
                    ...grid.viewport,
                    ref: measureRef,
                    style: {
                      scrollPaddingInlineStart: fixedWidth,
                      scrollPaddingBlockStart: 44,
                    },
                    role: "region",
                    tabIndex: 0,
                    "aria-label": "工程表をスクロール",
                    "data-gantt-scroll": "",
                    className:
                      "max-h-[68dvh] overflow-auto rounded-md border [&_[data-slot=table-container]]:overflow-visible [&_[data-grid-selected=true]]:bg-accent [&_[data-grid-column]:focus-visible]:outline-ring [&_[data-grid-column]:focus-visible]:-outline-offset-2 [&_[data-grid-column]:focus-visible]:outline-2",
                  }}
                >
                  <Table
                    role="grid"
                    aria-label="工程と工数"
                    className="table-fixed border-separate border-spacing-0"
                    style={{
                      width:
                        phaseActionsWidth +
                        layout.visible.reduce(
                          (sum, id) => sum + layout.widths[id],
                          0,
                        ),
                    }}
                  >
                    <colgroup>
                      {layout.visible.map((id) => (
                        <col key={id} style={{ width: layout.widths[id] }} />
                      ))}
                      <col style={{ width: phaseActionsWidth }} />
                    </colgroup>
                    <TableHeader className="sticky top-0 z-10 bg-muted">
                      <TableRow>
                        {layout.columns
                          .filter((column) => column.visible)
                          .map(({ id, label, canMove }) => (
                            <TableHead
                              key={id}
                              scope="col"
                              data-grid-column-header={id}
                              className={cn(
                                "relative",
                                id !== "name" && "text-right",
                                offsets.has(id) && "sticky z-10 bg-muted",
                              )}
                              style={cellPosition(id)}
                              title={
                                id === "completed"
                                  ? "完了件数 / 全タスク（中止を含む）"
                                  : undefined
                              }
                              {...(canMove ? drag.target(id) : {})}
                            >
                              <span
                                className={cn(
                                  "block truncate",
                                  canMove && "cursor-grab",
                                )}
                                {...(canMove ? drag.handle(id, label) : {})}
                              >
                                {label}
                              </span>
                              <GridColumnResizeHandle
                                label={label}
                                width={layout.widths[id]}
                                onPreview={(width) =>
                                  layout.previewWidth(id, width)
                                }
                                onResize={(width) => layout.onWidth(id, width)}
                                clamp={clampGridColumnWidth}
                                autoSize
                              />
                            </TableHead>
                          ))}
                        <TableHead scope="col">操作</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visiblePhases.map((phase, index) => {
                        const nameEditor = nameEditors.get(phase.id);
                        const key = String(phase.id);
                        const gridId = `phase:${phase.id}` as const;
                        const members = groups.get(key) ?? [];
                        return (
                          <Fragment key={phase.id}>
                            <TableRow
                              className={GANTT_ORDER_ROW}
                              data-gantt-order-id={phase.id}
                              data-gantt-order-group="planning-phases"
                            >
                              <TableCell
                                {...grid.cell(gridId, "name", {
                                  activateControl: "[data-phase-link]",
                                  editControl: "input",
                                })}
                                onKeyDownCapture={(event) => {
                                  if (
                                    event.key !== "F2" ||
                                    event.nativeEvent.isComposing ||
                                    event.keyCode === 229 ||
                                    event.altKey ||
                                    event.shiftKey ||
                                    event.ctrlKey ||
                                    event.metaKey ||
                                    (event.target !== event.currentTarget &&
                                      !(
                                        event.target instanceof Element &&
                                        event.target.closest(
                                          "[data-phase-link]",
                                        )
                                      )) ||
                                    !canRename(phase.id)
                                  )
                                    return;
                                  event.preventDefault();
                                  editName(phase);
                                }}
                                onClick={(event) => {
                                  if (
                                    event.defaultPrevented ||
                                    event.shiftKey ||
                                    event.metaKey ||
                                    event.ctrlKey ||
                                    event.altKey ||
                                    (event.target instanceof Element &&
                                      event.target.closest(
                                        "input,button,a,select,textarea,label,[contenteditable]",
                                      )) ||
                                    !canRename(phase.id)
                                  )
                                    return;
                                  editName(phase);
                                }}
                                className={cn(
                                  "whitespace-normal",
                                  offsets.has("name") &&
                                    "sticky z-1 bg-background",
                                )}
                                style={cellPosition("name")}
                              >
                                <div className="flex min-w-0 items-center gap-1">
                                  {canManage && visiblePhases.length > 1 && (
                                    <GanttOrderHandle
                                      id={phase.id}
                                      group="planning-phases"
                                      label={phase.name}
                                      previous={visiblePhases[index - 1]?.id}
                                      next={visiblePhases[index + 1]?.id}
                                      disabled={
                                        order.isPending ||
                                        journal.entries.length > 0 ||
                                        nameEditors.size > 0 ||
                                        detailsLocked
                                      }
                                      save={(move, label, trigger) =>
                                        order.mutate({
                                          kind: "phase",
                                          move,
                                          label,
                                          trigger,
                                        })
                                      }
                                    />
                                  )}
                                  {phase.color && (
                                    <span
                                      aria-hidden="true"
                                      className={`size-2.5 shrink-0 rounded-full ${phaseColors[phase.color].className}`}
                                    />
                                  )}
                                  {nameEditor ? (
                                    nameForm(nameEditor)
                                  ) : (
                                    <>
                                      <Button
                                        data-phase-toggle=""
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        aria-label={phase.name + "のタスク"}
                                        aria-expanded={expanded.has(key)}
                                        onClick={() => toggle(key)}
                                      >
                                        {expanded.has(key) ? (
                                          <ChevronDownIcon />
                                        ) : (
                                          <ChevronRightIcon />
                                        )}
                                      </Button>
                                      <Link
                                        data-phase-link={phase.id}
                                        className="min-w-0 truncate rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                        title={phase.name}
                                        href={phaseHref(phase.id)}
                                        prefetch={false}
                                        scroll={false}
                                        onNavigate={(event) =>
                                          showReadOnly(event, phase.id)
                                        }
                                      >
                                        {phase.name}
                                      </Link>
                                      {phase.archived_at && (
                                        <span className="text-xs text-muted-foreground">
                                          アーカイブ済み
                                        </span>
                                      )}
                                    </>
                                  )}
                                </div>
                              </TableCell>
                              {layout.visible
                                .filter((id) => id !== "name")
                                .map((id) => (
                                  <TableCell
                                    key={id}
                                    {...grid.cell(gridId, id)}
                                    className={cn(
                                      cellClass(id),
                                      id === "estimated" && "whitespace-normal",
                                    )}
                                    style={cellPosition(id)}
                                  >
                                    {id === "completed" &&
                                      Boolean(phase.task_count) && (
                                        <div className="ml-auto mb-1 h-1 w-14 rounded-full bg-muted">
                                          <div
                                            className="h-full rounded-full bg-[var(--status-info-chart)]"
                                            style={{
                                              width: `${(100 * (phase.completed_task_count ?? 0)) / phase.task_count!}%`,
                                            }}
                                          />
                                        </div>
                                      )}
                                    {id === "estimated" || id === "actual"
                                      ? metric(members, id)
                                      : phaseValues.get(gridId)?.[id]}
                                  </TableCell>
                                ))}
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-xs"
                                    aria-label={phase.name + "の設定"}
                                    disabled={
                                      detailsLocked ||
                                      nameEditors.has(phase.id) ||
                                      Boolean(recoveryFor(phase.id))
                                    }
                                    onClick={(e) => {
                                      if (!mayChangeDetails()) return;
                                      if (linkedId) setLinkedId(null);
                                      detailsTrigger.current = e.currentTarget;
                                      setRestoredDetail(undefined);
                                      setSelectedPhase({
                                        kind: "phase",
                                        phase_id: phase.id,
                                      });
                                    }}
                                  >
                                    <Settings2Icon />
                                  </Button>
                                  {canManage && (
                                    <>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={!canRename(phase.id)}
                                        data-rename-phase={phase.id}
                                        aria-label={`${phase.name}を編集`}
                                        onClick={() => editName(phase)}
                                      >
                                        編集
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={
                                          nameEditors.has(phase.id) ||
                                          Boolean(recoveryFor(phase.id)) ||
                                          selectedPhase?.phase_id ===
                                            phase.id ||
                                          order.isPending
                                        }
                                        aria-label={`${phase.name}を${phase.archived_at ? "復元" : "アーカイブ"}`}
                                        onClick={(event) => {
                                          archiveTrigger.current =
                                            event.currentTarget;
                                          setArchiveTarget({
                                            phase,
                                            action: phase.archived_at
                                              ? "restore"
                                              : "archive",
                                          });
                                        }}
                                      >
                                        {phase.archived_at
                                          ? "復元"
                                          : "アーカイブ"}
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                            {taskRows(key, {
                              kind: "phase",
                              phase_id: phase.id,
                            })}
                          </Fragment>
                        );
                      })}
                      {newNameEditor && (
                        <TableRow>
                          <TableCell colSpan={layout.visible.length + 1}>
                            {nameForm(newNameEditor)}
                          </TableCell>
                        </TableRow>
                      )}
                      {specialGroups.map(([key, label]) => {
                        const members = groups.get(key) ?? [];
                        const gridId = `phase:${key}` as const;
                        return (
                          <Fragment key={key}>
                            <TableRow className="bg-muted/30">
                              <TableCell
                                {...grid.cell(
                                  gridId,
                                  "name",
                                  phaseNameControls,
                                )}
                                className={cn(
                                  offsets.has("name") &&
                                    "sticky z-1 bg-background",
                                )}
                                style={cellPosition("name")}
                              >
                                <Button
                                  data-phase-toggle=""
                                  variant="ghost"
                                  size="sm"
                                  aria-expanded={expanded.has(key)}
                                  onClick={() => toggle(key)}
                                >
                                  {expanded.has(key) ? (
                                    <ChevronDownIcon />
                                  ) : (
                                    <ChevronRightIcon />
                                  )}
                                  {label}
                                </Button>
                              </TableCell>
                              {layout.visible
                                .filter((id) => id !== "name")
                                .map((id) => (
                                  <TableCell
                                    key={id}
                                    {...grid.cell(gridId, id)}
                                    className={cn(
                                      cellClass(id),
                                      id === "reserve" &&
                                        "text-muted-foreground",
                                    )}
                                    style={cellPosition(id)}
                                    aria-label={
                                      id === "reserve"
                                        ? "工程予備の対象外"
                                        : undefined
                                    }
                                  >
                                    {id === "estimated" || id === "actual"
                                      ? metric(members, id)
                                      : phaseValues.get(gridId)?.[id]}
                                  </TableCell>
                                ))}
                              <TableCell />
                            </TableRow>
                            {taskRows(key, { kind: key })}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </GridColumnContextMenu>
              </GridCellContextMenu>
            </div>
            {openPhase && (
              <PhaseDetailPanel
                key={
                  restoredDetail?.id ??
                  (selectedPhase ? "settings:" : "view:") + openPhase.phase_id
                }
                projectId={projectId}
                selection={openPhase}
                phase={selectedPhaseDetails}
                phases={allPhases}
                canManage={Boolean(selectedPhase) && canManage}
                canUpdate={
                  Boolean(selectedPhase) && canUpdate && !planning.pendingDraft
                }
                detailsLocked={detailsLocked}
                onDetailsLock={setDetailsLocked}
                journal={journal}
                restored={restoredDetail}
                onClose={closeDetails}
              />
            )}
          </div>
          {allPhases.some((phase) => phase.archived_at) && (
            <Button
              type="button"
              variant={showArchived ? "secondary" : "outline"}
              size="sm"
              className="self-start"
              aria-pressed={showArchived}
              disabled={nameEditors.size > 0 || order.isPending}
              onClick={() => setArchiveFilter(showArchived ? "" : "1")}
            >
              アーカイブ済みも表示
            </Button>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-sm">
          {result?.message}
        </p>
        {placedTask && canUpdate ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={Boolean(planning.pendingDraft)}
            onClick={(event) =>
              planning.openEditor(placedTask, event.currentTarget)
            }
          >
            このタスクの計画を編集
          </Button>
        ) : null}
      </div>
      {archiveTarget && canManage ? (
        <PhaseEditor
          key={
            archiveTarget.restored?.id ??
            `${archiveTarget.action}:${archiveTarget.phase?.id ?? "new"}`
          }
          projectId={projectId}
          phase={archiveTarget.phase}
          action={archiveTarget.action}
          journal={journal}
          restored={archiveTarget.restored}
          onClose={() => setArchiveTarget(undefined)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (archiveTrigger.current?.isConnected
              ? archiveTrigger.current
              : heading.current
            )?.focus();
          }}
        />
      ) : null}
      {placementOpen ? (
        <PlanningPlacementDialog
          projectId={projectId}
          phases={phases.data ?? []}
          initialPhaseId={newPhaseId}
          tasks={tasks ?? []}
          planning={planning}
          canUpdate={canUpdate && !phases.isError}
          onClose={() => setPlacementOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (canPlace ? placementTrigger : createTrigger).current?.focus();
          }}
          onSaved={(task, destination) => {
            lastOperation.current++;
            setResult({
              message: `「${task.title}」の所属を「${destination.label}」に変更しました。`,
              task,
            });
            setNewPhaseId(destination.assignment.phase_id ?? undefined);
            setPlacementOpen(false);
          }}
        />
      ) : null}
    </section>
  );
}

function usePhaseNameRecovery(
  projectId: number,
  userId: number | undefined,
  active: boolean,
  canManage: boolean,
  phases: ReturnType<typeof usePlanningPhases>,
  setNameEditors: React.Dispatch<
    React.SetStateAction<Map<PhaseEditorKey, PhaseNameEditor>>
  >,
) {
  const restoredKey = useRef<string | undefined>(undefined);
  const storageKey =
    canManage && userId !== undefined
      ? `syncnesto:pending-phase-names:${userId}:${projectId}`
      : undefined;
  const loadedPhases = phases.data;
  useEffect(() => {
    if (
      !active ||
      !storageKey ||
      !loadedPhases ||
      restoredKey.current === storageKey
    )
      return;
    const frame = requestAnimationFrame(() => {
      restoredKey.current = storageKey;
      const saves = readPhaseNameSaves(storageKey);
      if (!saves.length) return;
      setNameEditors((current) => {
        const editors = new Map(current);
        for (const save of saves) {
          const key = save.phaseId ?? "new";
          const phase = loadedPhases.find((item) => item.id === save.phaseId);
          if (!editors.has(key) && (phase || save.phaseId === null)) {
            editors.set(key, { phase: phase ?? null, restoredSave: save });
          }
        }
        return editors;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, loadedPhases, storageKey, setNameEditors]);

  return { storageKey };
}

function PhaseTotals({
  activePhases,
  tasks,
  metric,
}: {
  activePhases: PhaseIdentity[];
  tasks: TaskRead[] | undefined;
  metric: (members: TaskRead[], key: "estimated" | "actual") => React.ReactNode;
}) {
  return (
    <dl className="grid grid-cols-2 divide-x rounded-lg border bg-card py-3 sm:grid-cols-4">
      {[
        {
          label: "有効な工程",
          value: activePhases.length + "件",
          Icon: LayersIcon,
          tone: "info",
        },
        {
          label: "タスク",
          value: tasks ? tasks.length + "件" : "—",
          Icon: ClipboardListIcon,
          tone: "resolved",
        },
        {
          label: "見積工数",
          value: metric(tasks ?? [], "estimated"),
          Icon: TimerIcon,
          tone: "progress",
        },
        {
          label: "実績工数",
          value: metric(tasks ?? [], "actual"),
          Icon: Clock3Icon,
          tone: "success",
        },
      ].map(({ label, value, Icon, tone }) => (
        <div key={label} className="flex items-center gap-2 px-3">
          <Icon
            className="size-5"
            style={{ color: `var(--status-${tone}-chart)` }}
          />
          <div>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
