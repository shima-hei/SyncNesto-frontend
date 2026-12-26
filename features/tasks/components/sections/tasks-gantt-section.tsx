"use client";
import { type TasksGanttSectionProps } from "./gantt/gantt-section-props";
import {
  useGanttReveal,
  useGanttTasks,
  useGanttRows,
} from "./gantt/gantt-hierarchy";
import { useGanttDependencies } from "./gantt/gantt-relations";
import { useGanttCalendar, renderTimelineLayers } from "./gantt/gantt-calendar";
import { useGanttCreation } from "./gantt/gantt-creation";
import { useGanttInspector } from "./gantt/gantt-detail";
import {
  useGanttViewport,
  useGanttTargetFocus,
  useGanttRowNavigation,
  getGanttRetention,
  GanttWindow,
} from "./gantt/gantt-window";
import { DragLayer } from "./gantt/gantt-drag-layer";
import {
  useGanttSheet,
  renderGanttToolbar,
  renderGanttHeading,
} from "./gantt/gantt-columns";
import { useGanttEditing } from "./gantt/gantt-grid-editing";
import { useGanttOrdering } from "./gantt/gantt-ordering";
import { getGanttAuxiliaryRenderer } from "./gantt/gantt-auxiliary-rows";
import { GanttTaskEntry } from "./gantt/gantt-task-entry";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { GanttUnscheduledDropLane } from "../gantt/gantt-timeline-grid";

export function TasksGanttSection(props: TasksGanttSectionProps) {
  const view = useGanttViewport(props);
  const reveal = useGanttReveal(props, view);
  const model = useGanttTasks(props, reveal);
  useGanttTargetFocus(props, model, reveal, view);
  const links = useGanttDependencies(view, props, model, reveal);
  const calendar = useGanttCalendar(view, props, links, model);
  const detail = useGanttInspector(props, links, view, model);
  const creation = useGanttCreation(props, view, model, reveal, detail);
  const rows = useGanttRows(creation, model, props, links);
  const sheet = useGanttSheet(props, view, rows);
  const actionsBar = renderGanttToolbar(
    props,
    sheet,
    calendar,
    links,
    rows,
    reveal,
    view,
  );
  const windowing = useGanttRowNavigation(rows, creation, links, props, view);
  const editing = useGanttEditing(
    props,
    rows,
    view,
    links,
    model,
    windowing,
    sheet,
    creation,
    detail,
  );
  const ordering = useGanttOrdering(
    props,
    editing,
    rows,
    links,
    creation,
    reveal,
    detail,
    model,
  );
  const retention = getGanttRetention(
    view,
    ordering,
    props,
    model,
    links,
    windowing,
    creation,
  );
  const heading = renderGanttHeading(
    view,
    calendar,
    sheet,
    rows,
    props,
    editing,
    creation,
    links,
  );
  const backdrop = renderTimelineLayers(
    windowing,
    calendar,
    links,
    sheet,
    model,
    editing,
    detail,
  );
  const auxiliary = getGanttAuxiliaryRenderer(
    view,
    props,
    calendar,
    reveal,
    creation,
    ordering,
    links,
  );

  const { isLoading, controls, canUpdate } = props;
  const { orderDialog, orderFeedback } = ordering;
  const {
    creationPanels,
    panelTasks,
    dropDate,
    draggingUnscheduledTaskId,
    dropUnscheduledTask,
    setHighlightedDropDate,
  } = creation;
  const { toolbar } = actionsBar;
  const { bulkActions, gridViewport, editDialogs } = editing;
  const { dependencyBanner, range } = links;
  const { syncViewport, captureFocus, handleChartKey, rowBody, scroll } = view;
  const { columnStyle, sheetGrid } = sheet;
  const { logicalRows } = rows;
  const { timelineWidth, ganttGridStyle, visibleMilestones, calendarDialog } =
    calendar;
  const { headerRow } = heading;
  const { tasks } = model;
  const { layers } = backdrop;
  const { totalHeight, positioned } = windowing;
  const { retained } = retention;

  const { renderAuxiliary } = auxiliary;
  const { inspector, inspectorDialogs } = detail;

  if (isLoading) {
    return (
      <div className="space-y-2">
        {controls}
        <LoadingState
          message="ガントチャートを読み込んでいます。"
          className="rounded-md border p-4"
        />
      </div>
    );
  }

  return (
    <div className="@container relative flex flex-col gap-1">
      {orderDialog}

      {creationPanels}

      {toolbar}

      {bulkActions}

      {orderFeedback}

      {dependencyBanner}

      <div className="flex min-w-0 gap-2">
        <div
          {...gridViewport}
          role="region"
          data-gantt-scroll=""
          onScroll={(event) => syncViewport(event.currentTarget)}
          onFocusCapture={captureFocus}

          aria-label="ガントの日程表"
          aria-keyshortcuts="Home End"
          tabIndex={0}
          onKeyDown={handleChartKey}

          className="@container min-w-0 flex-1 max-h-[min(75dvh,60rem)] overflow-auto rounded-md border data-[gantt-reordering]:cursor-grabbing [--gantt-task-width:min(16rem,68cqi)] @min-[50rem]:[--gantt-task-width:min(var(--gantt-column-width),72cqi)] focus-visible:outline-2 focus-visible:outline-ring"
          style={columnStyle}
        >
          <div
            role="grid"
            aria-label="WBSと予定"
            aria-multiselectable="true"
            id={sheetGrid}
            aria-rowcount={logicalRows.length + 1}
            style={{
              minWidth: `calc(var(--gantt-task-width) + ${timelineWidth}px)`,
            }}
          >
            {headerRow}

            {tasks.length === 0 && (
              <p
                className="sticky left-0 w-fit p-3 text-sm text-muted-foreground"
                role="status"
              >
                表示するタスクがありません。
              </p>
            )}
            {canUpdate && panelTasks.length > 0 ? (
              <DragLayer source={dropDate}>
                {(highlightedDropDate) => (
                  <GanttUnscheduledDropLane
                    tasks={panelTasks}
                    range={range}
                    gridStyle={ganttGridStyle}
                    milestones={visibleMilestones}
                    isDragging={Boolean(draggingUnscheduledTaskId)}
                    highlightedDropDate={highlightedDropDate}
                    onDropTask={dropUnscheduledTask}
                    onDropDateHover={setHighlightedDropDate}
                    onDropDateClear={() => setHighlightedDropDate(null)}
                  />
                )}
              </DragLayer>
            ) : null}
            <div className="relative">
              {layers}

              <div
                ref={rowBody}
                role="rowgroup"
                style={{ height: totalHeight }}
                className="relative"
              >
                <GanttWindow
                  positioned={positioned}
                  retained={retained}
                  scroll={scroll}
                >
                  {(entry) => {
                    const { row, index, top, height } = entry;
                    const rowStyle = {
                      top,
                      height: row.kind === "create" ? undefined : height,
                    };
                    let content: React.ReactNode;
                    if (row.kind === "task") {
                      content = (
                        <GanttTaskEntry
                          entry={{ ...entry, row }}
                          props={props}
                          model={model}
                          links={links}
                          ordering={ordering}
                          creation={creation}
                          detail={detail}
                          sheet={sheet}
                          editing={editing}
                          calendar={calendar}
                        />
                      );
                    } else content = renderAuxiliary(row, index);

                    return (
                      <div
                        key={row.key}
                        className="absolute inset-x-0 border-b border-border/65"
                        style={rowStyle}
                      >
                        {content}
                      </div>
                    );
                  }}
                </GanttWindow>
              </div>
            </div>
          </div>
        </div>
        {inspector}
      </div>
      {inspectorDialogs}

      {calendarDialog}

      {editDialogs}
    </div>
  );
}
