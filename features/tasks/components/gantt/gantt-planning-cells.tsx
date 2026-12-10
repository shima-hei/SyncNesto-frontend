"use client";

import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { GanttEffortInput } from "./gantt-effort-input";
import type {
  EstimateWorksheetRow,
  ProjectEstimateStandard,
  TaskRead,
} from "@/lib/api/generated/model";

import { getTaskStatusLabel } from "../../constants/task-options";
import {
  displayedPlanningValues,
  type TaskPlanningController,
} from "../../hooks/use-task-planning";
import { type TaskPlanningValues } from "../../lib/task-planning";

import { getTaskStatusTone } from "../shared/task-badges";
import { sheetFields } from "../../lib/estimate-worksheet";
import { GanttEstimateInput } from "./gantt-estimate-input";
import {
  estimateFormValues,
  estimateMethodLabels,
} from "../../lib/task-estimate";
import { TaskProgressFields } from "./task-planning-editor";
import {
  ganttDateLabel,
  ganttDatesNeedYear,
  ganttEffortDisplay,
  ganttEffortLabel,
  type GanttEffortUnit,
} from "../../lib/gantt-display";
import type { GanttTaskSummary } from "../../lib/planning-phases";

export const GANTT_COLUMNS = "grid-cols-[var(--gantt-columns)]";
export const ganttColumnDefinitions = {
  selection: { label: "選択", width: 32, required: true },
  wbs: { label: "WBS", width: 58 },
  task: { label: "タスク名", width: 264, required: true },
  code: { label: "ID", width: 83, defaultVisible: false },
  phase: { label: "工程", width: 100, defaultVisible: false },
  assignee: { label: "担当", width: 104 },
  status: { label: "状態", width: 90 },
  progress: { label: "進捗率", width: 56 },
  start: { label: "開始", width: 88 },
  end: { label: "終了", width: 88 },
  estimate: { label: "見積", width: 84 },
  planned: { label: "計画", width: 84, defaultVisible: false },
  actual: { label: "実績", width: 84, defaultVisible: false },
  remaining: { label: "残工数", width: 84, defaultVisible: false },
};
export type GanttColumn = keyof typeof ganttColumnDefinitions;

type Changes = Partial<TaskPlanningValues>;

export function GanttPlanningCells({
  task,
  planning,
  editable,
  visible,
  renderCell,
  onTab,
  canEditEstimate,
  estimateStandard,
  estimateInput,
  onOpenEstimate,
  aggregate,
  referenceYear,
  effortUnit,
}: {
  task: TaskRead;
  planning: TaskPlanningController;
  editable: boolean;
  visible: readonly GanttColumn[];
  renderCell: (column: GanttColumn, child: ReactNode) => ReactNode;
  onTab: (column: GanttColumn, backward: boolean) => void;
  canEditEstimate: boolean;
  estimateStandard?: ProjectEstimateStandard["method"];
  estimateInput?: EstimateWorksheetRow;
  onOpenEstimate?: () => void;
  aggregate?: GanttTaskSummary;
  referenceYear: string;
  effortUnit: GanttEffortUnit;
}) {
  const row = planning.rows[task.id];
  const values = displayedPlanningValues(row, task);
  const progress = values.progressPercent || "—";
  const showYear = ganttDatesNeedYear(
    aggregate ? aggregate.start : values.startDate,
    aggregate ? aggregate.end : values.dueDate,
    referenceYear,
  );
  const commit = (baseline: TaskRead, changes: Changes) =>
    void planning.commit(baseline, changes);
  const common = { task, values, editable, commit };
  const effort = (value: number | string | null | undefined) =>
    ganttEffortDisplay(value, effortUnit) || "—";
  const estimateLabel = `見積工数（${ganttEffortLabel(effortUnit)}）`;
  const fields =
    estimateStandard && estimateStandard !== "simple"
      ? sheetFields[estimateStandard]
      : [];
  const methodValues =
    estimateInput && estimateInput.current.method === estimateStandard
      ? estimateFormValues(estimateInput.current)
      : undefined;
  return (
    <>
      {(["status", "progress"] as const).map(
        (column) =>
          visible.includes(column) &&
          renderCell(
            column,
            <PlanningCell
              {...common}
              label="進捗"
              value={`${getTaskStatusLabel(values.status)} ${progress}%`}
              alignEnd={column === "progress"}
              display={
                column === "status" ? (
                  <GanttStatusProgress status={values.status} />
                ) : (
                  <span className="tabular-nums">{progress}%</span>
                )
              }
            >
              {(current, change) => (
                <TaskProgressFields
                  values={current}
                  originalStatus={
                    row?.baseline.status ?? task.status ?? "backlog"
                  }
                  onChange={change}
                />
              )}
            </PlanningCell>,
          ),
      )}
      {(["startDate", "dueDate"] as const).map((field) => {
        const column = field === "startDate" ? "start" : "end";
        if (!visible.includes(column)) return null;
        const label = field === "startDate" ? "開始日" : "終了予定日";
        if (aggregate) {
          const date = column === "start" ? aggregate.start : aggregate.end;
          return renderCell(
            column,
            <span
              aria-label={`集約${label} ${ganttDateLabel(date)}、読み取り専用`}
              title={ganttDateLabel(date)}
              className="w-full px-1.5 text-xs font-medium tabular-nums"
            >
              {ganttDateLabel(date, showYear)}
            </span>,
          );
        }
        return renderCell(
          column,
          <PlanningCell
            {...common}
            label={label}
            value={ganttDateLabel(values[field], showYear)}
            fullValue={ganttDateLabel(values[field])}
            moveAfterTab={(backward) => onTab(column, backward)}
          >
            {(current, change) => (
              <Input
                autoFocus
                type="date"
                aria-label={label}
                value={current[field]}
                onChange={(event) => change({ [field]: event.target.value })}
              />
            )}
          </PlanningCell>,
        );
      })}
      {visible.includes("estimate") &&
        renderCell(
          "estimate",
          aggregate ? (
            <span
              className="w-full px-1.5 text-right text-xs font-medium tabular-nums"
              title={`集約見積（読み取り専用）・未入力 ${aggregate.estimate.missing}件、未確認 ${aggregate.estimate.unreviewed}件`}
            >
              {effort(
                aggregate.estimate.entered ? aggregate.estimate.minutes : null,
              )}
            </span>
          ) : canEditEstimate ? (
            <PlanningCell
              {...common}
              label={estimateLabel}
              value={effort(values.estimatedMinutes)}
              alignEnd
              moveAfterTab={(backward) => onTab("estimate", backward)}
            >
              {(current, change) => (
                <GanttEffortInput
                  autoFocus
                  minutes={current.estimatedMinutes}
                  aria-label={estimateLabel}
                  unit={effortUnit}
                  onChange={(estimatedMinutes) => change({ estimatedMinutes })}
                />
              )}
            </PlanningCell>
          ) : (
            <span
              className="grid w-full items-center gap-1 px-1 text-xs tabular-nums"
              style={{
                gridTemplateColumns: fields.length
                  ? `repeat(${fields.length},minmax(0,1fr)) 4.5rem`
                  : "minmax(0,1fr)",
              }}
            >
              {fields.length > 0 &&
              editable &&
              !row &&
              task.estimated_basis === "own" &&
              estimateStandard ? (
                <span
                  className="min-w-0"
                  style={{ gridColumn: `span ${fields.length}` }}
                >
                  <GanttEstimateInput
                    task={task}
                    method={estimateStandard}
                    values={methodValues}
                  />
                </span>
              ) : (
                fields.map((field) => (
                  <span
                    key={field}
                    className="truncate"
                    title={methodValues?.[field]}
                  >
                    {methodValues?.[field] || "—"}
                  </span>
                ))
              )}
              <span className="flex items-center justify-end gap-0.5">
                <span
                  title={
                    estimateInput?.current.method
                      ? estimateMethodLabels[estimateInput.current.method]
                      : undefined
                  }
                >
                  {effort(task.estimated_minutes)}
                </span>
                {onOpenEstimate && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1 text-[10px]"
                    onClick={onOpenEstimate}
                    aria-label={`${task.task_code}の見積を開く`}
                  >
                    詳細
                  </Button>
                )}
              </span>
            </span>
          ),
        )}
      {(["planned", "actual", "remaining"] as const).map((field) =>
        visible.includes(field)
          ? renderCell(
              field,
              <span className="w-full px-1.5 text-right text-xs tabular-nums">
                {effort(task[`${field}_minutes`])}
              </span>,
            )
          : null,
      )}
    </>
  );
}

export function GanttStatusProgress({
  status,
  progress,
}: {
  status?: string | null;
  progress?: string | number | null;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span
        className="size-1.5 shrink-0 rounded-full bg-[var(--gantt-status-dot)]"
        style={
          {
            "--gantt-status-dot": `var(--status-${getTaskStatusTone(status)}-chart)`,
          } as React.CSSProperties
        }
        aria-hidden
      />
      <span className="truncate text-xs">{getTaskStatusLabel(status)}</span>
      {progress != null && (
        <span className="shrink-0 text-xs tabular-nums">{progress}%</span>
      )}
    </span>
  );
}

function PlanningCell({
  task,
  label,
  value,
  fullValue = value,
  values,
  editable,
  children,
  display,
  commit,
  moveAfterTab,
  alignEnd,
}: {
  task: TaskRead;
  label: string;
  value: string;
  fullValue?: string;
  values: TaskPlanningValues;
  editable: boolean;
  display?: ReactNode;
  moveAfterTab?: (backward: boolean) => void;
  alignEnd?: boolean;
  commit: (baseline: TaskRead, changes: Changes) => void;
  children: (
    values: TaskPlanningValues,
    onChange: (changes: Changes) => void,
  ) => ReactNode;
}) {
  const [baseline, setBaseline] = useState<{
    task: TaskRead;
    values: TaskPlanningValues;
  } | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const [changes, setChanges] = useState<Changes>({});
  const editorRef = useRef<HTMLDivElement>(null);
  const tabNext = useRef<boolean>(undefined);
  const ariaLabel = `${task.task_code}の${label} ${fullValue}`;
  const apply = (next: Changes) => {
    if (!baseline) return;
    setBaseline(null);
    setChanges({});
    commit(baseline.task, next);
  };
  const trigger = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={`h-8 w-full min-w-0 rounded-sm px-1.5 text-xs tabular-nums ${alignEnd ? "justify-end" : "justify-start"}`}
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={Boolean(baseline)}
      title={fullValue}
      onClick={
        hasOpened
          ? undefined
          : () => {
              setHasOpened(true);
              setBaseline({ task, values });
            }
      }
    >
      {display ?? <span className="truncate">{value}</span>}
    </Button>
  );
  if (editable && !hasOpened) return trigger;
  return editable ? (
    <Popover
      open={Boolean(baseline)}
      onOpenChange={(next) => {
        setBaseline(next ? { task, values } : null);
        if (!next) setChanges({});
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        ref={editorRef}
        className="w-64 space-y-2"
        align="start"
        aria-label={`${task.task_code}の${label}`}
        onCloseAutoFocus={(event) => {
          if (tabNext.current === undefined || !moveAfterTab) return;
          event.preventDefault();
          const backward = tabNext.current;
          tabNext.current = undefined;
          // The exit animation can finish after another cell has opened.
          const active = document.activeElement;
          if (
            active &&
            active !== document.body &&
            !editorRef.current?.contains(active)
          )
            return;
          moveAfterTab(backward);
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (Object.keys(changes).length) apply(changes);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.nativeEvent.isComposing || event.keyCode === 229)
            )
              event.preventDefault();
            if (
              event.key === "Tab" &&
              moveAfterTab &&
              event.target instanceof HTMLInputElement &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              tabNext.current = event.shiftKey;
              if (Object.keys(changes).length) apply(changes);
              else setBaseline(null);
            }
          }}
          className="space-y-2"
        >
          {children({ ...(baseline?.values ?? values), ...changes }, (next) => {
            setChanges((previous) => ({ ...previous, ...next }));
          })}

          <Button
            type="submit"
            size="sm"
            disabled={!Object.keys(changes).length}
          >
            適用
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  ) : (
    <span
      className="min-w-0 truncate px-1.5 text-xs tabular-nums"
      title={ariaLabel}
    >
      {display ?? value}
    </span>
  );
}
