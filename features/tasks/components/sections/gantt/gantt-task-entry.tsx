import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttTasks } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";
import { type useGanttCalendar } from "./gantt-calendar";
import { type useGanttCreation } from "./gantt-creation";
import { type useGanttInspector } from "./gantt-detail";
import { type WindowEntry } from "./gantt-window";
import { DragLayer } from "./gantt-drag-layer";
import { type useGanttSheet } from "./gantt-columns";
import { type useGanttEditing } from "./gantt-grid-editing";
import { type useGanttOrdering } from "./gantt-ordering";

import {
  ArrowUpRightIcon,
  EllipsisIcon,
  GitBranchIcon,
  Layers2Icon,
  PencilIcon,
  PlusIcon,
  CalendarDaysIcon,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { displayedPlanningValues } from "../../../hooks/use-task-planning";
import { GANTT_ORDER_ROW } from "../../gantt/gantt-order-handle";
import { cn } from "@/lib/utils";
import { GanttTaskRow } from "../../gantt/gantt-task-row";

export function GanttTaskEntry({
  entry,
  props,
  model,
  links,
  ordering,
  creation,
  detail,
  sheet,
  editing,
  calendar,
}: {
  entry: WindowEntry & { row: Extract<WindowEntry["row"], { kind: "task" }> };
  props: Pick<
    TasksGanttSectionProps,
    | "projectId"
    | "planning"
    | "canUpdate"
    | "phases"
    | "effortUnit"
    | "estimateStandard"
    | "canCreate"
  >;
  model: ReturnType<typeof useGanttTasks>;
  links: ReturnType<typeof useGanttDependencies>;
  ordering: ReturnType<typeof useGanttOrdering>;
  creation: ReturnType<typeof useGanttCreation>;
  detail: ReturnType<typeof useGanttInspector>;
  sheet: ReturnType<typeof useGanttSheet>;
  editing: ReturnType<typeof useGanttEditing>;
  calendar: ReturnType<typeof useGanttCalendar>;
}) {
  const { task, siblings } = entry.row;
  const rowIndex = entry.index + 2;
  const {
    projectId,
    planning,
    canUpdate,
    phases,
    effortUnit,
    estimateStandard,
    canCreate,
  } = props;
  const {
    hierarchyById,
    normallyVisible,
    summaries,
    parentTaskIds,
    toggleTask,
  } = model;
  const {
    dependencyWarnings,
    range,
    jumpToDate,
    inspectedTaskIds,
    dependenciesByTask,
    focusLayout,
  } = links;
  const { taskOrder, dragTask } = ordering;
  const {
    dropDate,
    rememberTrigger,
    menuTrigger,
    returnToChart,
    openInlineCreate,
    unscheduledTasks,
    dropUnscheduledTask,
    setHighlightedDropDate,
  } = creation;
  const {
    withReturn,
    selectedTaskId,
    setEstimateRow,
    getTaskUserLabel,
    usersById,
    guardInspector,
    openTaskDetail,
  } = detail;
  const { rowLayouts, showParentOwn, showActual, columns, estimateRows } =
    sheet;
  const { selection, batch, statuses, toggleSelection, tableGrid } = editing;
  const { affectedIds, ganttGridStyle } = calendar;
  const taskPath = `/projects/joined/${projectId}/tasks/${task.id}`;
  const hierarchyPath = [task.title];
  const seen = new Set([task.id]);
  let ancestor = task.parent_task_id;
  while (ancestor && !seen.has(ancestor)) {
    const parent = hierarchyById.get(ancestor);
    if (!parent) break;
    seen.add(ancestor);
    hierarchyPath.push(parent.title);
    ancestor = parent.parent_task_id;
  }
  const assigneeId = Number(
    displayedPlanningValues(planning.rows[task.id], task).assigneeId,
  );

  const temporary = !normallyVisible.has(task.id);
  const rowEditable = canUpdate && !temporary;
  const warnings = dependencyWarnings.get(task.id) ?? [];
  const { orderControl, phaseMove } = taskOrder(task, siblings, rowEditable);

  return (
    <div
      key={task.id}
      data-gantt-task-id={task.id}
      data-gantt-order-group={orderControl?.group}
      data-gantt-order-id={orderControl?.id}
      className={cn("h-full", GANTT_ORDER_ROW)}
    >
      <DragLayer source={dropDate}>
        {(highlightedDropDate) => (
          <GanttTaskRow
            phases={phases}
            rowIndex={rowIndex}
            task={task}
            detailHref={withReturn(taskPath)}
            hierarchyPath={hierarchyPath.reverse().join(" / ")}
            mountedLayouts={rowLayouts}
            warnings={warnings}
            range={range}
            onJumpToDate={jumpToDate}
            summary={summaries.get(task.id)}
            showParentOwn={showParentOwn}
            showActual={showActual}
            effortUnit={effortUnit}
            selected={selection.checked.has(task.id)}
            inspectorSelected={selectedTaskId === task.id}
            dependencyState={
              inspectedTaskIds
                ? inspectedTaskIds.has(task.id)
                  ? "related"
                  : "muted"
                : undefined
            }
            hasOverdueAssumption={affectedIds.has(task.id)}
            selectionControl={
              rowEditable ? (
                <input
                  type="checkbox"
                  checked={selection.checked.has(task.id)}
                  disabled={batch.isPending || statuses.isPending}
                  className="size-3 shrink-0 accent-primary"
                  aria-label={`${task.task_code}を選択`}
                  onChange={(event) => {
                    const extend =
                      event.nativeEvent instanceof MouseEvent &&
                      event.nativeEvent.shiftKey;
                    toggleSelection(task.id, event.target.checked, extend);
                  }}
                />
              ) : undefined
            }
            columns={columns.visible}
            renderCell={(column, child) => (
              <div
                key={column}
                role="gridcell"
                {...tableGrid.cell(task.id, column)}
                className="flex min-h-8 min-w-0 items-center px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[grid-selected=true]:bg-primary/10"
              >
                {child}
              </div>
            )}
            onTab={(column, backward) =>
              tableGrid.moveFocusByTab({ id: task.id, column }, backward)
            }
            estimateStandard={estimateStandard}
            estimateInput={estimateRows.get(task.id)}
            onOpenEstimate={() => setEstimateRow(task)}
            gridStyle={ganttGridStyle}
            assigneeLabel={
              assigneeId ? getTaskUserLabel(assigneeId) : "担当なし"
            }
            assigneeAvatarUrl={
              assigneeId ? usersById.get(assigneeId)?.avatar_url : undefined
            }
            orderControl={
              orderControl ? { ...orderControl, phaseMove } : undefined
            }
            addChild={
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6 shrink-0 opacity-0 group-data-[gantt-row-selected=true]/gantt-row:opacity-100 group-hover/gantt-row:opacity-100 group-focus-within/gantt-row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
                    aria-label={`${task.title}の行メニュー`}
                    onPointerDown={(event) => {
                      rememberTrigger(event.currentTarget);
                    }}
                    onKeyDown={(event) => {
                      rememberTrigger(event.currentTarget);
                    }}
                  >
                    <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-60 max-w-[calc(100vw-1rem)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto"
                  onCloseAutoFocus={(event) => {
                    if (
                      menuTrigger()?.getClientRects().length ||
                      document.activeElement !== document.body
                    )
                      return;
                    event.preventDefault();
                    returnToChart();
                  }}
                >
                  <DropdownMenuItem asChild>
                    <Link
                      href={withReturn(taskPath)}
                      prefetch={false}
                      onNavigate={(event) => {
                        if (
                          guardInspector({
                            kind: "detail",
                            href: withReturn(taskPath),
                          })
                        )
                          event.preventDefault();
                      }}
                    >
                      <ArrowUpRightIcon aria-hidden />
                      詳細を開く
                    </Link>
                  </DropdownMenuItem>
                  {rowEditable && (
                    <DropdownMenuItem
                      onSelect={() => {
                        const trigger = menuTrigger();
                        if (trigger) openTaskDetail(task.id, trigger);
                      }}
                    >
                      <PencilIcon aria-hidden />
                      タスクを編集
                    </DropdownMenuItem>
                  )}
                  {canCreate && !temporary && !task.phase_archived && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => openInlineCreate(task, false)}
                      >
                        <PlusIcon aria-hidden />
                        子タスクを追加
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => openInlineCreate(task, true)}
                      >
                        <PlusIcon aria-hidden />
                        同階層に追加
                      </DropdownMenuItem>
                    </>
                  )}
                  {(rowEditable || dependenciesByTask.has(task.id)) && (
                    <DropdownMenuSeparator />
                  )}
                  {rowEditable && parentTaskIds.has(task.id) && (
                    <DropdownMenuItem
                      onSelect={() => {
                        const trigger = menuTrigger();
                        if (trigger) planning.openEditor(task, trigger);
                      }}
                    >
                      <CalendarDaysIcon aria-hidden />
                      自己予定を編集
                    </DropdownMenuItem>
                  )}
                  {rowEditable && (
                    <DropdownMenuItem
                      onSelect={() => {
                        const trigger = menuTrigger();
                        if (trigger) openTaskDetail(task.id, trigger, "phase");
                      }}
                    >
                      <Layers2Icon aria-hidden />
                      工程を変更
                    </DropdownMenuItem>
                  )}
                  {dependenciesByTask.has(task.id) && (
                    <DropdownMenuItem
                      onSelect={() => {
                        const trigger = menuTrigger();
                        if (trigger)
                          openTaskDetail(task.id, trigger, "dependencies");
                      }}
                    >
                      <GitBranchIcon aria-hidden />
                      依存関係を確認
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            }
            highlightedDropDate={highlightedDropDate}
            unscheduledTasks={unscheduledTasks}
            hasChildren={parentTaskIds.has(task.id)}
            isCollapsed={focusLayout.collapsed.has(task.id)}
            canUpdate={
              rowEditable &&
              !planning.pendingDraft &&
              !batch.isPending &&
              !batch.unknown &&
              !["unknown", "conflict"].includes(
                planning.rows[task.id]?.status ?? "",
              )
            }
            planning={planning}
            canEditPlanning={rowEditable}
            onToggleCollapse={() => toggleTask(task)}
            onDragActive={(active) => {
              dragTask(task, active);
            }}
            onOpenDetail={openTaskDetail}
            onInspectDependency={(trigger) =>
              openTaskDetail(
                task.id,
                trigger,
                "dependencies",
                warnings.length === 1 ? warnings[0].id : undefined,
              )
            }
            onDropUnscheduledTask={(task, dropDate) =>
              dropUnscheduledTask(task, dropDate)
            }
            onDropDateHover={setHighlightedDropDate}
            onDropDateClear={() => setHighlightedDropDate(null)}
          />
        )}
      </DragLayer>
    </div>
  );
}
