import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttReveal } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";
import { type useGanttCalendar } from "./gantt-calendar";
import { type useGanttCreation } from "./gantt-creation";

import { type useGanttViewport, type WindowEntry } from "./gantt-window";

import { type useGanttOrdering } from "./gantt-ordering";

import { type ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format/date";
import { phaseColors } from "../../../lib/phase-colors";
import {
  GANTT_ORDER_ROW,
  GanttOrderHandle,
} from "../../gantt/gantt-order-handle";
import { GanttContextTaskButton } from "../../gantt/gantt-quick-task";
import { getTimelineBarStyle } from "../../../lib/gantt-timeline";
import { GanttChildQuickRow } from "../../gantt/gantt-task-row";

export function getGanttAuxiliaryRenderer(
  view: ReturnType<typeof useGanttViewport>,
  props: TasksGanttSectionProps,
  calendar: ReturnType<typeof useGanttCalendar>,
  reveal: ReturnType<typeof useGanttReveal>,
  creation: ReturnType<typeof useGanttCreation>,
  ordering: ReturnType<typeof useGanttOrdering>,
  links: ReturnType<typeof useGanttDependencies>,
) {
  const { inputRow } = view;
  const {
    projectId,
    planning,
    canReorder = true,
    canReorderPhases,
    unscheduledGroup,
    canCreate,
  } = props;
  const { ganttGridStyle } = calendar;
  const { revealTask, setClosedGroups, collapsedGroups } = reveal;
  const {
    closeInlineCreate,
    onCreateDraftChange,
    moreUnscheduled,
    unscheduledByPhase,
    showUnscheduled,
  } = creation;
  const { phaseByKey, getOrderControl, displayedPhaseIds } = ordering;
  const { range } = links;
  const renderAuxiliary = (
    row: Exclude<WindowEntry["row"], { kind: "task" }>,
    index: number,
  ) => {
    let content: ReactNode;
    if (row.kind === "create") {
      content = (
        <div ref={inputRow} role="row" aria-rowindex={index + 2}>
          <GanttChildQuickRow
            key={
              row.target.parentTaskId
                ? `parent-${row.target.parentTaskId}`
                : `root-${row.target.anchorId}`
            }
            projectId={projectId}
            target={row.target}
            planning={planning}
            gridStyle={ganttGridStyle}
            onCreated={revealTask}
            onClose={closeInlineCreate}
            onDraftChange={onCreateDraftChange}
          />
        </div>
      );
    } else if (row.kind === "more") {
      const { group, limit, rows } = row.value;
      content = (
        <div
          role="row"
          aria-rowindex={index + 2}
          className="grid"
          style={ganttGridStyle}
        >
          <div
            role="gridcell"
            className="sticky left-0 z-10 border-r bg-background"
          >
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => moreUnscheduled(group.key, limit)}
            >
              未日程をさらに表示（残り {rows?.remaining ?? 0} 件）
            </Button>
          </div>
        </div>
      );
    } else {
      const { group, rows } = row.value;
      const phase = phaseByKey.get(group.key);
      const phaseTone = phase?.color
        ? phaseColors[phase.color].className
        : undefined;
      const phaseId = phase?.id;
      const totalUnscheduled = unscheduledByPhase.get(group.key)?.length ?? 0;
      const expanded = rows !== null;
      const start = phase?.planned_start_date;
      const end = phase?.planned_end_date;
      const periodBar =
        start && end && start <= end
          ? getTimelineBarStyle(new Date(start), new Date(end), range)
          : null;
      const periodLabel =
        start && end && start <= end
          ? `工程全体の予定期間 ${formatDate(start)}〜${formatDate(end)}`
          : undefined;
      const orderControl =
        canReorder && canReorderPhases && phaseId !== undefined
          ? getOrderControl(
              "phase",
              "phases",
              phaseId,
              group.label,
              displayedPhaseIds,
            )
          : undefined;
      content = (
        <div
          key={group.key}
          data-gantt-group-key={group.key}
          data-gantt-order-group={orderControl?.group}
          data-gantt-order-id={orderControl?.id}
          className={GANTT_ORDER_ROW}
        >
          <div
            role="row"
            aria-rowindex={index + 2}
            className="grid border-b bg-muted/40"
            style={ganttGridStyle}
          >
            <div
              role="gridcell"
              data-gantt-phase-drop={
                phase || group.key === "shared" || group.key === "unclassified"
                  ? group.key
                  : undefined
              }
              data-gantt-phase-archived={Boolean(phase?.archived_at)}
              className="sticky left-0 z-10 flex h-[27px] min-w-0 items-center gap-0.5 border-r bg-muted px-2 data-[gantt-phase-active=true]:bg-primary/15 data-[gantt-phase-active=true]:ring-1 data-[gantt-phase-active=true]:ring-inset data-[gantt-phase-active=true]:ring-primary data-[gantt-phase-active=disabled]:cursor-not-allowed"
            >
              {orderControl && <GanttOrderHandle {...orderControl} />}
              <h3 className="min-w-0 break-words text-sm font-medium">
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="flex max-w-full min-w-0 items-center gap-1 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring"
                  title={group.label}
                  onClick={() =>
                    setClosedGroups(
                      (expanded
                        ? [...collapsedGroups, group.key]
                        : [...collapsedGroups].filter(
                            (key) => key !== group.key,
                          )
                      ).join(","),
                    )
                  }
                >
                  {expanded ? (
                    <ChevronDownIcon className="size-4 shrink-0" />
                  ) : (
                    <ChevronRightIcon className="size-4 shrink-0" />
                  )}
                  <span
                    aria-hidden="true"
                    className={`h-3 w-0.5 shrink-0 rounded-sm ${phaseTone ?? "bg-muted-foreground/50"}`}
                  />
                  <span className="truncate">{group.label}</span>
                  <span className="shrink-0 text-xs font-normal tabular-nums text-foreground">
                    {group.tasks.length}件
                  </span>
                </button>
              </h3>
              {totalUnscheduled > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="ml-auto h-7 shrink-0 px-1.5 text-xs text-muted-foreground"
                  aria-label={`「${group.label}」の未日程 ${totalUnscheduled}件を表示`}
                  aria-expanded={unscheduledGroup === group.key}
                  aria-controls="planning-unscheduled"
                  onClick={(event) => {
                    showUnscheduled(group.key, event.currentTarget);
                  }}
                >
                  未日程 {totalUnscheduled}
                </Button>
              )}
              {canCreate && phase && !phase.archived_at && (
                <GanttContextTaskButton
                  target={{
                    label: phase.name,
                    phaseAssignment: group.key,
                  }}
                  projectId={projectId}
                  planning={planning}
                  onCreated={(task) => revealTask(task, true)}
                />
              )}
            </div>
            <div className="relative flex items-center">
              {periodLabel && <span className="sr-only">{periodLabel}</span>}
              {periodBar && (
                <div
                  className={`absolute h-1.5 rounded-full ${phaseTone ?? "bg-foreground/50"}`}
                  data-gantt-phase-summary={phaseId}
                  style={periodBar}
                  title={periodLabel}
                />
              )}
            </div>
          </div>
        </div>
      );
    }
    return content;
  };
  return { renderAuxiliary } as const;
}
