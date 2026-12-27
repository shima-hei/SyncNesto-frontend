import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttRows, type useGanttTasks } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttCreation } from "./gantt-creation";
import { type useGanttInspector } from "./gantt-detail";
import {
  type useGanttViewport,
  type useGanttRowNavigation,
} from "./gantt-window";

import { type useGanttSheet } from "./gantt-columns";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import type {
  GanttPlanningConfirmation,
  TaskRead,
} from "@/lib/api/generated/model";
import { getPlanningPhaseKey } from "../../../lib/planning-phases";
import { getTaskPlanningValues } from "../../../lib/task-planning";
import { getTaskStatusLabel } from "../../../constants/task-options";
import { pasteGanttPlans } from "../../../lib/gantt-paste";
import { useBulkUpdateTasks } from "../../../hooks/use-bulk-update-tasks";
import { GanttBulkPlanning } from "../../gantt/gantt-bulk-planning";
import { TaskBulkActions } from "../../pages/controls/task-bulk-actions";
import { ganttEffortText } from "../../../lib/gantt-display";

export function useGanttEditing(
  props: TasksGanttSectionProps,
  rows: ReturnType<typeof useGanttRows>,
  view: ReturnType<typeof useGanttViewport>,
  links: ReturnType<typeof useGanttDependencies>,
  model: ReturnType<typeof useGanttTasks>,
  windowing: ReturnType<typeof useGanttRowNavigation>,
  sheet: ReturnType<typeof useGanttSheet>,
  creation: ReturnType<typeof useGanttCreation>,
  detail: ReturnType<typeof useGanttInspector>,
) {
  const {
    planning,
    projectId,
    visibilityScope,
    effortUnit,
    canUpdate,
    estimateStandard,
  } = props;
  const { gridRows } = rows;
  const { user, chartRef } = view;
  const { visibleById } = links;
  const { normallyVisible, parentTaskIds, summaries } = model;
  const { revealGridRow } = windowing;
  const { columns, showParentOwn } = sheet;
  const { phaseLabels } = creation;
  const { getTaskUserLabel, usersById } = detail;
  const [paste, setPaste] = useState<ReturnType<typeof pasteGanttPlans>>();
  const [confirmation, setConfirmation] = useState<GanttPlanningConfirmation>();
  const { batch, phaseTransfer } = planning;
  const statuses = useBulkUpdateTasks(projectId);
  const previewPlan = async (edits: ReturnType<typeof pasteGanttPlans>) => {
    if (planning.isSavingRow || phaseTransfer.busy || phaseTransfer.uncertain) {
      toast.info("保存中の行が確定してから、一括変更を確認してください。");
      return;
    }
    setPaste(edits);
    setConfirmation(undefined);
    setConfirmation(await batch.preview(edits.rows));
  };
  useEffect(() => {
    if (!paste && !batch.isPending && !batch.unknown) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [paste, batch.isPending, batch.unknown]);

  const [checkedRows, setCheckedRows] = useProjectViewPreference<string>(
    projectId,
    "gantt-selected-rows",
    "",
  );
  const checkedIds = checkedRows
    .split(",")
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  const selection = useGridRowSelection({
    persisted: {
      ids: checkedIds,
      onChange: (ids) => setCheckedRows(ids.join(",")),
    },
    rows: gridRows,
    scope: `${user?.id}:${projectId}`,
  });
  const selectedTasks = selection.selected.flatMap((id) => {
    const task = visibleById.get(id);
    return task && normallyVisible.has(id) ? [task] : [];
  });

  const blockedSelection = selectedTasks.some((task) =>
    Boolean(planning.rows[task.id]),
  );
  const hiddenSelected = selection.checked.size - selection.selected.length;
  const statusSelection = useRef<TaskRead[] | undefined>(undefined);
  const [statusResult, setStatusResult] = useState("");
  const tableGrid = useTableGrid({
    regionRef: chartRef,
    revealRow: revealGridRow,
    rows: gridRows,
    columns: columns.visible,
    scope: `${projectId}:${visibilityScope}`,
    value: ({ id, column }) => {
      const row = visibleById.get(id);
      if (!row) return;
      const values = getTaskPlanningValues(row);
      const aggregate =
        !showParentOwn && parentTaskIds.has(id) ? summaries.get(id) : undefined;
      return {
        selection: "",
        wbs: summaries.get(id)?.number,
        task: row.title,
        code: row.task_code,
        phase: row.phase_name ?? phaseLabels.get(getPlanningPhaseKey(row)),
        assignee: row.assignee_id ? getTaskUserLabel(row.assignee_id) : "",
        status: getTaskStatusLabel(row.status),
        progress: `${values.progressPercent}%`,
        start: aggregate ? aggregate.start : values.startDate,
        end: aggregate ? aggregate.end : values.dueDate,
        estimate: ganttEffortText(
          aggregate
            ? aggregate.estimate.entered
              ? aggregate.estimate.minutes
              : null
            : values.estimatedMinutes,
          effortUnit,
        ),
        planned: ganttEffortText(row.planned_minutes, effortUnit),
        actual: ganttEffortText(row.actual_minutes, effortUnit),
        remaining: ganttEffortText(row.remaining_minutes, effortUnit),
      }[column];
    },
    onPasteCells: canUpdate
      ? (text, origin, selected) => {
          try {
            if (planning.pendingDraft || batch.unknown || batch.isPending)
              throw new Error("保存結果と編集中の変更を確認してください。");
            const planned = pasteGanttPlans({
              text,
              rows: gridRows,
              columns: columns.visible,
              origin,
              range: selected,
              getTask: (id) =>
                planning.rows[id] || !normallyVisible.has(id)
                  ? undefined
                  : visibleById.get(id),
              allowDates: (task) =>
                showParentOwn || !parentTaskIds.has(task.id),
              allowEstimate: (task) =>
                (showParentOwn || !parentTaskIds.has(task.id)) &&
                estimateStandard === "simple" &&
                task.estimated_basis === "own",
              effortUnit,
              assigneeId: (label) => {
                const matches = [...usersById.values()].filter(
                  (entry) =>
                    getTaskUserLabel(entry.id) === label ||
                    String(entry.id) === label,
                );
                return matches.length === 1 ? matches[0].id : undefined;
              },
            });
            if (planned.rows.length) void previewPlan(planned);
            else toast.info("変更する値がありません。");
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "貼り付けできませんでした。",
            );
          }
        }
      : undefined,
  });

  const gridViewport = tableGrid.viewport;

  const toggleSelection = (id: number, checked: boolean, extend: boolean) => {
    selection.toggle(id, checked, extend);
    statusSelection.current = undefined;
  };
  const selectVisible = (checked: boolean) => {
    selection.selectAll(checked);
    statusSelection.current = undefined;
  };
  const bulkActions = (
    <>
      {" "}
      {canUpdate && (selection.checked.size > 0 || batch.unknown) && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="WBSの一括操作"
        >
          <TaskBulkActions
            projectId={projectId}
            selectedCount={selectedTasks.length}
            eligibleCount={blockedSelection ? 0 : selectedTasks.length}
            selectionCleared={false}
            requiresReturnReason={selectedTasks.some(
              (task) => task.status !== "returned",
            )}
            isPending={statuses.isPending || batch.isPending || batch.unknown}
            onClearSelection={selection.clear}
            onApply={async (values) => {
              if (blockedSelection || batch.unknown) return false;
              const targets = statusSelection.current ?? selectedTasks;
              const result = await statuses.bulkUpdateTasks(targets, values);
              if (!result) return false;
              statusSelection.current = undefined;
              setStatusResult(
                `保存 ${result.saved.length}件 / 失敗 ${result.failed.length}件 / 結果不明 ${result.unknown.length}件`,
              );
              selection.clear();
              return true;
            }}
            actionKinds={["status"]}
            onOpenAction={() => {
              statusSelection.current = selectedTasks;
            }}
            feedback={
              statusResult ? (
                <span role="status">{statusResult}</span>
              ) : undefined
            }
          />
          <GanttBulkPlanning
            projectId={projectId}
            tasks={selectedTasks}
            onPreview={(edits) => void previewPlan(edits)}
            disabled={
              blockedSelection ||
              batch.unknown ||
              batch.isPending ||
              statuses.isPending
            }
          />
          {hiddenSelected > 0 && (
            <span className="text-xs text-muted-foreground">
              表示外 {hiddenSelected}件は更新対象外
            </span>
          )}
          {batch.unknown && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void batch.checkUnknown()}
            >
              一括保存の現在値を確認
            </Button>
          )}
        </div>
      )}
      {!selection.checked.size && statusResult && (
        <p className="text-xs" role="status">
          {statusResult}
        </p>
      )}
    </>
  );
  const editDialogs = (
    <>
      {" "}
      <GridPastePreview
        rows={paste?.preview}
        description="開始・終了・担当・見積を確定します。「解除」は空欄として保存します。"
        pending={batch.isPending}
        approveDisabled={batch.unknown || planning.isSavingRow || !confirmation}
        restoreFocus={tableGrid.restorePasteFocus}
        onClose={() => setPaste(undefined)}
        feedback={
          batch.unknown ? (
            <Button
              variant="outline"
              size="sm"
              disabled={batch.isPending}
              onClick={async () => {
                if (await batch.checkUnknown()) setPaste(undefined);
              }}
            >
              現在値を確認
            </Button>
          ) : !confirmation && paste && !batch.isPending ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void previewPlan(paste)}
            >
              変更内容を再確認
            </Button>
          ) : undefined
        }
        onApply={async () => {
          if (
            !paste ||
            !confirmation ||
            planning.isSavingRow ||
            paste.rows.some((row) => planning.rows[row.task_id])
          )
            return;
          if (Date.now() / 1000 > confirmation.expires_at) {
            setConfirmation(undefined);
            toast.error(
              "確認の有効期限を過ぎました。変更内容を再確認してください。",
            );
            return;
          }
          const saved = await batch.save(
            paste.rows,
            confirmation,
            (tasks) => planning.recordBatch(paste.before, tasks),
            paste.before,
          );
          if (saved) setPaste(undefined);
        }}
      />
    </>
  );
  return {
    selection,
    selectedTasks,
    phaseTransfer,
    batch,
    selectVisible,
    statuses,
    toggleSelection,
    tableGrid,
    bulkActions,
    gridViewport,
    editDialogs,
  } as const;
}
