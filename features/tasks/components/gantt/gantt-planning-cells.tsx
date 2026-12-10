"use client";

import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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

import { TaskStatusBadge } from "../shared/task-badges";
import { sheetFields } from "../../lib/estimate-worksheet";
import { GanttEstimateInput } from "./gantt-estimate-input";
import {
  estimateFormValues,
  estimateMethodLabels,
} from "../../lib/task-estimate";
import { TaskProgressFields } from "./task-planning-editor";

export const GANTT_COLUMNS = "grid-cols-[var(--gantt-columns)]";
export const ganttColumnDefinitions = {
  task: { label: "WBS / ID / タスク", width: 282, required: true },
  phase: { label: "工程", width: 84 },
  assignee: { label: "担当", width: 72 },
  status: { label: "状態・進捗", width: 112 },
  start: { label: "開始", width: 72 },
  end: { label: "終了", width: 72 },
  estimate: { label: "見積（分）", width: 84 },
  planned: { label: "計画（分）", width: 84, defaultVisible: false },
  actual: { label: "実績（分）", width: 84, defaultVisible: false },
  remaining: { label: "残（分）", width: 84, defaultVisible: false },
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
}) {
  const row = planning.rows[task.id];
  const values = displayedPlanningValues(row, task);
  const progress = values.progressPercent || "—";
  const dateLabel = (date: string) =>
    date ? date.slice(5).replace("-", "/") : "—";
  const commit = (baseline: TaskRead, changes: Changes) =>
    void planning.commit(baseline, changes);
  const common = { task, values, editable, commit };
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
      {visible.includes("status") &&
        renderCell(
          "status",
          <PlanningCell
            {...common}
            label="進捗"
            value={`${getTaskStatusLabel(values.status)} ${progress}%`}
            display={
              <GanttStatusProgress status={values.status} progress={progress} />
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
        )}
      {(["startDate", "dueDate"] as const).map((field) => {
        const column = field === "startDate" ? "start" : "end";
        if (!visible.includes(column)) return null;
        const label = field === "startDate" ? "開始日" : "終了予定日";
        return renderCell(
          column,
          <PlanningCell
            {...common}
            label={label}
            value={dateLabel(values[field])}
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
          canEditEstimate ? (
            <PlanningCell
              {...common}
              label="見積工数（分）"
              value={values.estimatedMinutes || "—"}
              moveAfterTab={(backward) => onTab("estimate", backward)}
            >
              {(current, change) => (
                <Input
                  autoFocus
                  inputMode="numeric"
                  aria-label="見積工数（分）"
                  value={current.estimatedMinutes}
                  onChange={(event) =>
                    change({ estimatedMinutes: event.target.value })
                  }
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
              <span className="flex items-center justify-between gap-0.5">
                <span
                  title={
                    estimateInput?.current.method
                      ? estimateMethodLabels[estimateInput.current.method]
                      : undefined
                  }
                >
                  {task.estimated_minutes ?? "—"}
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
              <span className="px-1.5 text-xs tabular-nums">
                {task[`${field}_minutes`] ?? "—"}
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
      <TaskStatusBadge status={status} />
      <span className="shrink-0 text-xs tabular-nums">{progress ?? 0}%</span>
    </span>
  );
}

function PlanningCell({
  task,
  label,
  value,
  values,
  editable,
  children,
  display,
  commit,
  moveAfterTab,
}: {
  task: TaskRead;
  label: string;
  value: string;
  values: TaskPlanningValues;
  editable: boolean;
  display?: ReactNode;
  moveAfterTab?: (backward: boolean) => void;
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
  const tabNext = useRef<boolean>(undefined);
  const ariaLabel = `${task.task_code}の${label} ${value}`;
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
      className="h-8 w-full min-w-0 justify-start rounded-sm px-1.5 text-xs tabular-nums"
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={Boolean(baseline)}
      title={value}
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
        className="w-64 space-y-2"
        align="start"
        aria-label={`${task.task_code}の${label}`}
        onCloseAutoFocus={(event) => {
          if (tabNext.current === undefined || !moveAfterTab) return;
          event.preventDefault();
          const backward = tabNext.current;
          tabNext.current = undefined;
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
