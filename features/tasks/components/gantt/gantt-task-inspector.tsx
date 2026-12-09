"use client";

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
import Link from "next/link";

import type { SelectableUser } from "@/components/shared/forms/user-select";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { PhaseListItem, TaskRead } from "@/lib/api/generated/model";

import { getTaskStatusLabel } from "../../constants/task-options";
import {
  displayedPlanningValues,
  type TaskPlanningController,
} from "../../hooks/use-task-planning";
import {
  ganttDateLabel,
  ganttEffortDisplay,
  ganttEffortLabel,
  type GanttEffortUnit,
} from "../../lib/gantt-display";
import type { GanttTaskSummary } from "../../lib/planning-phases";
import { getTaskPhaseOptions } from "../../lib/task-phase-options";
import { TaskUserSelectField } from "../forms/task-user-select-field";
import { GanttEffortInput } from "./gantt-effort-input";
import {
  TaskPlanningDateFields,
  TaskProgressFields,
} from "./task-planning-editor";

export const GANTT_INSPECTOR_DESKTOP = "(min-width: 64rem)";
function watchDesktop(update: () => void) {
  const query = window.matchMedia(GANTT_INSPECTOR_DESKTOP);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

export type GanttInspectorSection = "heading" | "phase" | "dependencies";

export function GanttTaskInspector({
  task,
  summary,
  phases,
  planning,
  editable,
  estimateEditable,
  effortUnit,
  assigneeLabel,
  usersById,
  detailHref,
  focus,
  onClose,
  onDetail,
  related,
  advanced,
}: {
  task: TaskRead;
  summary?: GanttTaskSummary;
  phases: PhaseListItem[];
  planning: TaskPlanningController;
  editable: boolean;
  estimateEditable: boolean;
  effortUnit: GanttEffortUnit;
  assigneeLabel: string;
  usersById: ReadonlyMap<number, SelectableUser>;
  detailHref: string;
  focus: { field: GanttInspectorSection; request: number };
  onClose: () => void;
  onDetail: (href: string) => boolean;
  related: ReactNode;
  advanced: ReactNode;
}) {
  const desktop = useSyncExternalStore(
    watchDesktop,
    () => window.matchMedia(GANTT_INSPECTOR_DESKTOP).matches,
    () => false,
  );
  const labelId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const phaseField = useRef<HTMLSelectElement>(null);
  const dependencySection = useRef<HTMLHeadingElement>(null);
  const row = planning.rows[task.id];
  const values = displayedPlanningValues(row, task);
  const phaseOptions = getTaskPhaseOptions(
    phases,
    values.phaseAssignment,
    row?.baseline
      ? displayedPlanningValues(undefined, row.baseline).phaseAssignment
      : values.phaseAssignment,
  );
  const phaseLabel = phaseOptions.find(
    (item) => item.value === values.phaseAssignment,
  )?.label;
  const needsCheck = row?.status === "unknown" || row?.status === "conflict";
  const pending = row?.status === "pending";
  const disabled =
    !editable ||
    pending ||
    needsCheck ||
    Boolean(planning.pendingDraft) ||
    planning.phaseTransfer.busy ||
    planning.phaseTransfer.uncertain;
  const edit = (changes: Parameters<TaskPlanningController["edit"]>[1]) =>
    planning.edit(task, changes);
  const focusField = () => {
    const target =
      focus.field === "phase" && !disabled
        ? phaseField.current
        : focus.field === "dependencies"
          ? dependencySection.current
          : heading.current;
    (target ?? heading.current)?.focus();
  };
  useEffect(() => {
    if (!desktop) return;
    const frame = requestAnimationFrame(() => {
      const target =
        focus.field === "phase" && !phaseField.current?.disabled
          ? phaseField.current
          : focus.field === "dependencies"
            ? dependencySection.current
            : heading.current;
      (target ?? heading.current)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [desktop, task.id, focus.field, focus.request]);

  const headingClass =
    "line-clamp-2 break-words text-base font-semibold focus-visible:outline-2 focus-visible:outline-ring";
  const controlClass =
    "h-8 w-full rounded-md border border-input bg-background px-2 text-sm";
  const body = (
    <>
      <div className="flex shrink-0 items-start justify-between gap-2 border-b px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">
            {task.task_code}
          </p>
          {desktop ? (
            <h2
              id={labelId}
              ref={heading}
              tabIndex={-1}
              className={headingClass}
              title={task.title}
            >
              {task.title}
            </h2>
          ) : (
            <SheetTitle
              ref={heading}
              tabIndex={-1}
              className={headingClass}
              title={task.title}
            >
              {task.title}
            </SheetTitle>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          <Button asChild variant="ghost" size="icon-sm">
            <Link
              href={detailHref}
              prefetch={false}
              aria-label="タスク詳細を開く"
              title="タスク詳細を開く"
              onNavigate={(event) => {
                if (onDetail(detailHref)) event.preventDefault();
              }}
            >
              <ArrowUpRightIcon aria-hidden />
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="右ペインを閉じる"
            onClick={onClose}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2.5 text-sm">
        <section
          aria-labelledby={`${labelId}-basic`}
          className="space-y-2 pb-3"
        >
          <h3 id={`${labelId}-basic`} className="text-xs font-semibold">
            基本情報
          </h3>
          {editable ? (
            <>
              <Field>
                <FieldLabel htmlFor={`${labelId}-phase`}>工程</FieldLabel>
                <select
                  ref={phaseField}
                  id={`${labelId}-phase`}
                  className={controlClass}
                  disabled={disabled}
                  value={values.phaseAssignment}
                  onChange={(event) =>
                    edit({ phaseAssignment: event.target.value })
                  }
                >
                  {phaseOptions.map((item) => (
                    <option
                      key={item.value}
                      value={item.value}
                      disabled={item.disabled}
                    >
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <TaskUserSelectField
                projectId={task.project_id}
                label="担当者"
                value={values.assigneeId}
                retainedUser={usersById.get(Number(values.assigneeId))}
                loadUsersOnOpen
                disabled={disabled}
                onChange={(assigneeId) => edit({ assigneeId })}
              />
              <TaskProgressFields
                compact
                values={values}
                originalStatus={
                  row?.baseline.status ?? task.status ?? "backlog"
                }
                disabled={disabled}
                onChange={edit}
              />
            </>
          ) : (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">工程</dt>
              <dd>{phaseLabel}</dd>
              <dt className="text-muted-foreground">担当者</dt>
              <dd>{task.assignee_id ? assigneeLabel : "—"}</dd>
              <dt className="text-muted-foreground">状態</dt>
              <dd>{getTaskStatusLabel(task.status)}</dd>
              <dt className="text-muted-foreground">進捗率</dt>
              <dd>{values.progressPercent}%</dd>
            </dl>
          )}
        </section>
        <section
          aria-labelledby={`${labelId}-dates`}
          className="space-y-2 border-t py-3"
        >
          <h3 id={`${labelId}-dates`} className="text-xs font-semibold">
            予定・工数
          </h3>
          {summary && (
            <div className="space-y-0.5 text-xs">
              <p className="font-medium">親の集約期間</p>
              <p className="tabular-nums">
                {ganttDateLabel(summary.start)}〜{ganttDateLabel(summary.end)}
              </p>
              <p className="text-muted-foreground">
                完了 {summary.done}/{summary.count}件 · 予定未確定{" "}
                {summary.undated}件
              </p>
            </div>
          )}
          {summary && <p className="text-xs font-medium">親の自己予定</p>}
          {editable ? (
            <TaskPlanningDateFields
              compact
              values={values}
              disabled={disabled}
              onChange={edit}
            />
          ) : (
            <p className="tabular-nums">
              {ganttDateLabel(values.startDate)}〜
              {ganttDateLabel(values.dueDate)}
            </p>
          )}
          <Field>
            <FieldLabel
              htmlFor={estimateEditable ? `${labelId}-estimate` : undefined}
            >
              見積工数（{ganttEffortLabel(effortUnit)}）
            </FieldLabel>
            {estimateEditable ? (
              <GanttEffortInput
                id={`${labelId}-estimate`}
                minutes={values.estimatedMinutes}
                unit={effortUnit}
                disabled={disabled}
                placeholder="未設定"
                onChange={(estimatedMinutes) => edit({ estimatedMinutes })}
              />
            ) : (
              <p>
                {ganttEffortDisplay(values.estimatedMinutes, effortUnit) || "—"}
              </p>
            )}
          </Field>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
            <dt className="text-muted-foreground">実績期間</dt>
            <dd className="tabular-nums">
              {ganttDateLabel(task.actual_start_date)}〜
              {ganttDateLabel(task.actual_end_date)}
            </dd>
            <dt className="text-muted-foreground">実績工数</dt>
            <dd>
              {ganttEffortDisplay(task.actual_minutes, effortUnit) || "—"}{" "}
              {task.actual_minutes != null && ganttEffortLabel(effortUnit)}
            </dd>
          </dl>
        </section>
        <section
          aria-labelledby={`${labelId}-related`}
          className="space-y-2 border-t py-3"
        >
          <h3
            ref={dependencySection}
            id={`${labelId}-related`}
            tabIndex={-1}
            className="text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            関連・依存
          </h3>
          {related}
        </section>
        {advanced && (
          <details className="border-t py-2">
            <summary className="cursor-pointer text-xs font-semibold">
              その他のタスク操作
            </summary>
            <div className="mt-2">{advanced}</div>
          </details>
        )}
      </div>
      {row ? (
        <div className="shrink-0 space-y-1 border-t px-4 py-2">
          {row.message && (
            <p role="status" className="text-xs text-destructive">
              {row.message}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <span
              className="me-auto text-xs text-muted-foreground"
              aria-live="polite"
            >
              {pending
                ? "保存中"
                : needsCheck
                  ? "現在値の確認が必要"
                  : "未保存"}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending || needsCheck}
              onClick={() => planning.discard(task.id)}
            >
              取消
            </Button>
            {needsCheck ? (
              <Button
                type="button"
                size="sm"
                disabled={planning.checkingId === task.id}
                onClick={() => void planning.confirm(task.id)}
              >
                現在値を確認
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  void planning.save(task, { inlineFeedback: true })
                }
              >
                保存
              </Button>
            )}
          </div>
        </div>
      ) : editable && planning.lastSaved?.task.id === task.id ? (
        <p
          className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground"
          role="status"
        >
          保存済み
        </p>
      ) : null}
    </>
  );

  return desktop ? (
    <aside
      aria-labelledby={labelId}
      data-gantt-inspector=""
      className="flex max-h-[min(75dvh,60rem)] w-[clamp(22.5rem,29vw,26.25rem)] shrink-0 flex-col overflow-hidden rounded-md border bg-background"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.nativeEvent.isComposing &&
          !event.defaultPrevented
        ) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {body}
    </aside>
  ) : (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        aria-describedby={undefined}
        showCloseButton={false}
        data-gantt-inspector=""
        className="gap-0 data-[side=right]:w-full data-[side=right]:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          focusField();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {body}
      </SheetContent>
    </Sheet>
  );
}
