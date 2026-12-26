"use client";

import {
  closedPhaseKeys,
  closedTaskIds,
} from "@/features/tasks/lib/planning-view";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  memo,
  useSyncExternalStore,
} from "react";
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EllipsisIcon,
  GitBranchIcon,
  Layers2Icon,
  PencilIcon,
  PlusIcon,
  CalendarDaysIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueries } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GridColumnSettings } from "@/components/shared/grids/grid-column-settings";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useGridColumnPreferences } from "@/hooks/use-grid-column-preferences";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { useScrollRegionPosition } from "@/hooks/use-scroll-region-position";
import { useAuth } from "@/features/auth/providers/auth-provider";
import type {
  CalendarEventRead,
  GanttResponse,
  GanttPlanningConfirmation,
  MilestoneRead,
  PhaseListItem,
  ProjectEstimateStandard,
  TaskDependencyRead,
  TaskRead,
} from "@/lib/api/generated/model";
import {
  useListAssumptionsProjectsProjectIdGanttAssumptionsGet,
  useListEventsProjectsProjectIdGanttEventsGet,
} from "@/lib/api/generated/project-schedule/project-schedule";
import { getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryOptions } from "@/lib/api/generated/task-estimates/task-estimates";
import {
  formatDate,
  toCalendarDate,
  toCalendarDateInput,
} from "@/lib/format/date";

import {
  getPlanningPhaseKey,
  getPlanningPhaseLabels,
  isUnscheduledTask,
  summarizeGanttTree,
} from "../../lib/planning-phases";
import {
  buildGanttRows,
  type InlineGanttCreateTarget,
} from "../../lib/gantt-rows";
import { useGanttOrder } from "../../hooks/use-gantt-order";
import { phaseColors } from "../../lib/phase-colors";
import {
  displayedPlanningValues,
  type TaskPlanningController,
} from "../../hooks/use-task-planning";
import {
  getTaskPlanningValues,
  overlayPlanningTask,
} from "../../lib/task-planning";
import { getTodayGanttRange } from "../../lib/gantt-range-controls";
import {
  GANTT_COLUMNS,
  ganttColumnDefinitions,
  type GanttColumn,
} from "../gantt/gantt-planning-cells";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import {
  GANTT_ORDER_ROW,
  GanttOrderHandle,
  type GanttOrderControl,
} from "../gantt/gantt-order-handle";
import {
  GanttContextTaskButton,
  GanttQuickTask,
} from "../gantt/gantt-quick-task";
import { getGanttDependencyWarnings } from "../../lib/gantt-dependency-warnings";
import {
  GanttMilestoneLines,
  TodayLine,
  WeekendBands,
} from "../gantt/gantt-timeline-overlays";
import {
  GanttTimelineHeader,
  GanttUnscheduledDropLane,
} from "../gantt/gantt-timeline-grid";
import { UnscheduledTasksPanel } from "../gantt/unscheduled-tasks-panel";
import { cn } from "@/lib/utils";
import { getTaskStatusLabel } from "../../constants/task-options";
import {
  type DateRange,
  type GanttDisplayUnit,
  getDateColumnStyle,
  getDateRange,
  getGanttDisplayRange,
  getInclusiveDays,
  getTimelineBarStyle,
  getTimelineWidth,
} from "../../lib/gantt-timeline";
import {
  GANTT_INSPECTOR_DESKTOP,
  GanttTaskInspector,
  type GanttInspectorSection,
} from "../gantt/gantt-task-inspector";
import { TaskEditableSection } from "../forms/task-editable-section";
import { EstimatePanel } from "./task-estimate-panel";
import { GanttEffortOverview } from "../gantt/gantt-effort-overview";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  CalendarEventDialog,
  type CalendarEditorTarget,
} from "../gantt/gantt-calendar";
import { isOverdueAssumption } from "../gantt/gantt-assumptions";
import { pasteGanttPlans } from "../../lib/gantt-paste";
import { useBulkUpdateTasks } from "../../hooks/use-bulk-update-tasks";
import { GanttBulkPlanning } from "../gantt/gantt-bulk-planning";
import { TaskBulkActions } from "../pages/controls/task-bulk-actions";
import { GanttWorkbookDialog } from "../gantt/gantt-workbook-dialog";
import { GanttParentEditor } from "../gantt/gantt-parent-editor";
import { GanttDependencyLines } from "../gantt/gantt-dependency-lines";
import { GanttDependencyInspection } from "../gantt/gantt-dependency-inspection";
import { GanttChildQuickRow, GanttTaskRow } from "../gantt/gantt-task-row";
import { sheetFields, sheetLabels } from "../../lib/estimate-worksheet";
import {
  createGanttScrollStore,
  ganttRowHeight,
} from "../../lib/gantt-viewport";
import {
  type GanttPositionedRow,
  positionGanttRows,
  windowGanttRows,
} from "../../lib/gantt-row-window";
import {
  ganttDateLabel,
  ganttEffortLabel,
  ganttEffortText,
  type GanttEffortUnit,
} from "../../lib/gantt-display";

type TasksGanttSectionProps = {
  projectId: number;
  controls: ReactNode;
  gantt: GanttResponse | null;
  rangeTasks?: TaskRead[];
  hierarchyTasks?: TaskRead[];
  dependencyTasks?: TaskRead[];
  onEstimate?: (task: TaskRead) => void;
  active?: boolean;
  estimateStandard?: ProjectEstimateStandard["method"];
  phases: PhaseListItem[];
  canCreate: boolean;
  quickOpen: boolean;
  effortUnit: GanttEffortUnit;
  setEffortUnit: (unit: GanttEffortUnit) => void;
  focusTaskId?: number;
  visibilityScope: string;
  isLoading: boolean;
  displayUnit: GanttDisplayUnit;
  displayStart: string;
  displayEnd: string;
  onRangeChange: (range: { startDate: string; endDate: string }) => void;
  canUpdate: boolean;
  canReorder?: boolean;
  canReorderPhases: boolean;
  planning: TaskPlanningController;
  unscheduledGroup: string | null;
  onUnscheduledGroupChange: (key: string | null) => void;
  onMilestoneSelect: (milestone: MilestoneRead) => void;
};

const EMPTY_TASKS: TaskRead[] = [];
const EMPTY_DEPENDENCIES: GanttResponse["dependencies"] = [];
const EMPTY_MILESTONES: MilestoneRead[] = [];
const EMPTY_EVENTS: CalendarEventRead[] = [];
const UNSCHEDULED_ROW_BATCH = 20;

type InspectorIntent =
  | { kind: "close" }
  | { kind: "detail"; href: string }
  | { kind: "locate"; task: TaskRead; date?: string | null }
  | {
      kind: "task";
      id: number;
      field: GanttInspectorSection;
      trigger?: HTMLButtonElement;
      dependencyId?: number;
    };

type ChartOrigin = {
  scope: string;
  top: number;
  left: number;
  trigger?: HTMLElement | null;
};
type WindowEntry = GanttPositionedRow<
  ReturnType<typeof buildGanttRows>["logicalRows"][number]
>;
type PaintRow = (entry: WindowEntry) => ReactNode;
const GanttWindowRow = memo(function GanttWindowRow({
  entry,
  paint,
}: {
  entry: WindowEntry;
  paint: PaintRow;
}) {
  return paint(entry);
});
function GanttWindow({
  positioned,
  retained,
  scroll,
  children,
}: {
  positioned: WindowEntry[];
  retained: ReadonlySet<number>;
  scroll: ReturnType<typeof createGanttScrollStore>;
  children: PaintRow;
}) {
  const { top, height } = useSyncExternalStore(
    scroll.subscribe,
    scroll.getSnapshot,
    scroll.getSnapshot,
  );
  return windowGanttRows(positioned, top, height, retained).map((entry) => (
    <GanttWindowRow key={entry.row.key} entry={entry} paint={children} />
  ));
}

function useGanttPositions(
  view: ReturnType<typeof useGanttViewport>,
  logicalRows: ReturnType<typeof buildGanttRows>["logicalRows"],
  inlineCreate?: InlineGanttCreateTarget,
) {
  const {
    mountedLayouts,
    chartRef,
    rowBody,
    gridHeader,
    syncViewport,
    inputRow,
  } = view;
  const [inlineHeight, setInlineHeight] = useState(78);
  useEffect(() => {
    const element = inputRow.current;
    if (!inlineCreate || !element) return;
    const observer = new ResizeObserver(() =>
      setInlineHeight(Math.ceil(element.offsetHeight)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inlineCreate, inputRow]);
  const compact = mountedLayouts.active === "compact";
  const { positioned, totalHeight, taskPositions } = useMemo(() => {
    const { positioned, totalHeight } = positionGanttRows(logicalRows, (row) =>
      ganttRowHeight(row.kind, compact, inlineHeight),
    );
    const taskPositions = new Map(
      positioned.flatMap((entry) =>
        entry.row.kind === "task" ? [[entry.row.task.id, entry] as const] : [],
      ),
    );
    return { positioned, totalHeight, taskPositions };
  }, [logicalRows, compact, inlineHeight]);
  const revealGridRow = useCallback(
    (id: number) => {
      const position = taskPositions.get(id);
      const region = chartRef.current;
      const body = rowBody.current;
      if (!position || !region || !body) return false;
      region.scrollTop =
        position.top +
        body.getBoundingClientRect().top -
        region.getBoundingClientRect().top +
        region.scrollTop -
        (gridHeader.current?.offsetHeight ?? 0);
      syncViewport(region);
      return true;
    },
    [taskPositions, chartRef, syncViewport, rowBody, gridHeader],
  );
  return { positioned, totalHeight, taskPositions, revealGridRow };
}

function createDragSignal<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    read: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: T) {
      if (value === next) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
  };
}
function DragLayer<T>({
  source,
  children,
}: {
  source: ReturnType<typeof createDragSignal<T>>;
  children: (value: T) => ReactNode;
}) {
  return children(
    useSyncExternalStore(source.subscribe, source.read, source.read),
  );
}
function useGanttViewport(props: TasksGanttSectionProps) {
  const {
    projectId,
    displayUnit,
    displayStart,
    displayEnd,
    isLoading,
    visibilityScope,
  } = props;
  const { user } = useAuth();

  const desktopHeader = useRef<HTMLDivElement>(null);
  const gridHeader = useRef<HTMLDivElement>(null);
  const rowBody = useRef<HTMLDivElement>(null);
  const inputRow = useRef<HTMLDivElement>(null);
  const [scroll] = useState(createGanttScrollStore);
  const [viewportWidth, setViewportWidth] = useState(1320);

  const [focusedRow, setFocusedRow] = useState<number>();
  const [focusedGroup, setFocusedGroup] = useState<string>();

  const [mountedLayouts, setMountedLayouts] = useState({
    desktop: false,
    compact: false,
    active: null as "desktop" | "compact" | null,
  });
  const layoutReady = mountedLayouts.desktop || mountedLayouts.compact;
  const chartRef = useScrollRegionPosition(
    `syncnesto:gantt-scroll:${user?.id ?? "default"}:${projectId}:${displayUnit}:${displayStart}:${displayEnd}`,
    !isLoading && layoutReady,
  );

  useEffect(() => {
    const header = desktopHeader.current;
    if (isLoading || !header) return;
    const syncLayout = () => {
      const layout = header.getClientRects().length ? "desktop" : "compact";
      // Keep any mounted editors alive when the container changes size.
      setMountedLayouts((current) =>
        current.active === layout
          ? current
          : { ...current, [layout]: true, active: layout },
      );
    };
    const frame = requestAnimationFrame(syncLayout);
    const observer = new ResizeObserver(syncLayout);
    observer.observe(header);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [isLoading]);
  const syncViewport = useCallback(
    (region: HTMLDivElement) => {
      const body = rowBody.current;
      const top = Math.max(
        0,
        body
          ? region.getBoundingClientRect().top -
              body.getBoundingClientRect().top
          : 0,
      );
      const height = region.clientHeight || 620;
      const width = region.clientWidth || 1320;
      setViewportWidth(width);
      scroll.measure(top, height);
    },
    [scroll],
  );

  useEffect(() => {
    const region = chartRef.current;
    if (isLoading || !region) return;
    const observer = new ResizeObserver(() => syncViewport(region));
    observer.observe(region);
    return () => observer.disconnect();
  }, [chartRef, isLoading, syncViewport]);

  const captureFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-gantt-task-id]",
    );
    if (row) setFocusedRow(Number(row.dataset.ganttTaskId));
    const group = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-gantt-group-key]",
    );
    setFocusedGroup(group?.dataset.ganttGroupKey);
  };
  const readOrigin = (trigger?: HTMLElement | null) => {
    const chart = chartRef.current;
    return chart
      ? {
          scope: visibilityScope,
          top: chart.scrollTop,
          left: chart.scrollLeft,
          trigger,
        }
      : null;
  };
  const restoreOrigin = useCallback(
    (origin: ChartOrigin) => {
      requestAnimationFrame(() => {
        const chart = chartRef.current;
        if (!chart) return;
        if (origin.scope === visibilityScope)
          chart.scrollTo({ top: origin.top, left: origin.left });
        if (origin.trigger?.getClientRects().length) {
          origin.trigger.focus({ preventScroll: true });
          return;
        }
        // 外枠の幅によって同じ行が通常表示とコンパクト表示で切り替わる。
        const task = origin.trigger?.dataset.ganttDependencyTrigger;
        const replacement = task
          ? Array.from(
              chart.querySelectorAll<HTMLButtonElement>(
                `[data-gantt-dependency-trigger="${CSS.escape(task)}"]`,
              ),
            ).find((button) => button.getClientRects().length > 0)
          : undefined;
        (replacement ?? chart).focus({ preventScroll: true });
      });
    },
    [chartRef, visibilityScope],
  );
  const containsTarget = useCallback(
    (target: Element) => chartRef.current?.contains(target),
    [chartRef],
  );
  const focusChart = (trigger?: HTMLElement | null, preventScroll = false) =>
    (trigger?.isConnected ? trigger : chartRef.current)?.focus(
      preventScroll ? { preventScroll } : undefined,
    );
  const focusStart = () => {
    chartRef.current?.scrollTo({ left: 0 });
    focusChart(null, true);
  };
  const focusCreate = () =>
    chartRef.current
      ?.querySelector<HTMLInputElement>("[data-gantt-create-row] input")
      ?.focus();
  const scrollToCreate = useCallback(
    () =>
      chartRef.current
        ?.querySelector("[data-gantt-create-row]")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    [chartRef],
  );
  const showRecent = useCallback(
    (id: number, focusRow: boolean) => {
      const row = chartRef.current?.querySelector<HTMLElement>(
        `[data-gantt-task-id="${id}"]`,
      );
      row?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focusRow) {
        Array.from(
          row?.querySelectorAll<HTMLButtonElement>("[data-gantt-task-title]") ??
            [],
        )
          .find((button) => button.getClientRects().length)
          ?.focus({ preventScroll: true });
      }
    },
    [chartRef],
  );
  const focusTitle = useCallback(
    (focusTaskId: number) => {
      const row = chartRef.current?.querySelector<HTMLElement>(
        `[data-gantt-task-id="${focusTaskId}"]`,
      );
      const title = [
        ...(row?.querySelectorAll<HTMLButtonElement>(
          "[data-gantt-task-title]",
        ) ?? []),
      ].find((button) => button.getClientRects().length);
      if (title) {
        title.scrollIntoView({ block: "nearest", inline: "nearest" });
        title.focus({ preventScroll: true });
        return true;
      }
    },
    [chartRef],
  );
  const focusDependency = useCallback(
    (id: number, date: string | null | undefined, range: DateRange) => {
      const region = chartRef.current;
      if (!region) return;
      if (date)
        region.scrollLeft = Math.max(
          0,
          ((new Date(date).getTime() - range.start.getTime()) /
            86400000 /
            getInclusiveDays(range)) *
            getTimelineWidth(range, displayUnit) -
            24,
        );
      const button = [
        ...region.querySelectorAll<HTMLButtonElement>(
          `[data-gantt-task-id="${id}"] [data-gantt-task-title]`,
        ),
      ].find((node) => node.getClientRects().length);
      (button ?? region).focus({ preventScroll: true });
      return true;
    },
    [chartRef, displayUnit],
  );
  return {
    layoutReady,
    showRecent,
    focusTitle,
    readOrigin,
    restoreOrigin,
    containsTarget,
    user,
    focusChart,
    scrollToCreate,
    focusCreate,
    viewportWidth,
    mountedLayouts,
    focusStart,
    focusDependency,
    chartRef,
    focusedRow,
    focusedGroup,
    syncViewport,
    captureFocus,
    gridHeader,
    desktopHeader,
    rowBody,
    scroll,
    inputRow,
  } as const;
}
function useGanttReveal(
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
) {
  const { projectId, visibilityScope, isLoading } = props;
  const { layoutReady, showRecent } = view;
  const { setClosedGroups, setClosedTasks, collapsedGroups, collapsed } =
    useGanttCollapse(projectId);

  const [recent, setRecent] = useState<{
    task: TaskRead;
    scope: string;
    focusRow: boolean;
  }>();

  const revealed = recent?.scope === visibilityScope ? recent : undefined;
  useEffect(() => {
    if (!revealed || isLoading || !layoutReady) return;
    const frame = requestAnimationFrame(() => {
      showRecent(revealed.task.id, revealed.focusRow);
    });
    return () => cancelAnimationFrame(frame);
  }, [showRecent, revealed, isLoading, layoutReady]);
  const revealTask = (task: TaskRead, focusRow = false) => {
    const groupKey = getPlanningPhaseKey(task);
    if (collapsedGroups.has(groupKey))
      setClosedGroups(
        [...collapsedGroups].filter((key) => key !== groupKey).join(","),
      );
    if (task.parent_task_id && collapsed.has(task.parent_task_id))
      setClosedTasks(
        [...collapsed].filter((id) => id !== task.parent_task_id).join(","),
      );
    setRecent({ task, scope: visibilityScope, focusRow });
  };

  return {
    revealed,
    setClosedTasks,
    collapsed,
    collapsedGroups,
    setClosedGroups,
    revealTask,
  } as const;
}
function useGanttTasks(
  props: TasksGanttSectionProps,
  reveal: ReturnType<typeof useGanttReveal>,
) {
  const { gantt, planning, hierarchyTasks, rangeTasks } = props;
  const { revealed, setClosedTasks, collapsed } = reveal;
  const incoming = gantt?.tasks ?? EMPTY_TASKS;
  const recentTask = revealed?.task;
  const savedRecent = planning.lastSaved?.task;
  const pinnedTask =
    savedRecent && savedRecent.id === recentTask?.id ? savedRecent : recentTask;
  const planningRows = planning.rows;
  const withDraft = useCallback(
    (task: TaskRead) =>
      planningRows[task.id]
        ? overlayPlanningTask(
            task,
            displayedPlanningValues(planningRows[task.id], task),
          )
        : task,
    [planningRows],
  );
  const tasks = useMemo(
    () =>
      (pinnedTask && !incoming.some((task) => task.id === pinnedTask.id)
        ? [...incoming, pinnedTask]
        : incoming
      ).map(withDraft),
    [incoming, pinnedTask, withDraft],
  );
  const hierarchy = useMemo(
    () => hierarchyTasks?.map(withDraft) ?? tasks,
    [hierarchyTasks, tasks, withDraft],
  );
  const summaries = useMemo(() => summarizeGanttTree(hierarchy), [hierarchy]);
  const hierarchyById = useMemo(
    () => new Map(hierarchy.map((task) => [task.id, task])),
    [hierarchy],
  );

  const descendantsOf = (taskId: number) => {
    const children = new Map<number, number[]>();
    for (const item of hierarchy) {
      if (item.parent_task_id == null) continue;
      const ids = children.get(item.parent_task_id) ?? [];
      ids.push(item.id);
      children.set(item.parent_task_id, ids);
    }
    const seen = new Set([taskId]);
    const stack = [...(children.get(taskId) ?? [])];
    while (stack.length) {
      const next = stack.pop()!;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(children.get(next) ?? []));
    }
    return [...seen];
  };

  const normallyVisible = useMemo(
    () => new Set(tasks.map(({ id }) => id)),
    [tasks],
  );

  const milestones = gantt?.milestones ?? EMPTY_MILESTONES;
  const datedTasks = useMemo(
    () =>
      (rangeTasks?.map(withDraft) ?? tasks).filter(
        (task) => !isUnscheduledTask(task),
      ),
    [rangeTasks, tasks, withDraft],
  );

  const parentTaskIds = useMemo(
    () =>
      new Set(
        hierarchy.flatMap((task) => [
          ...(task.parent_task_id == null ? [] : [task.parent_task_id]),
          ...(task.has_children ? [task.id] : []),
        ]),
      ),
    [hierarchy],
  );
  const toggleTask = (task: TaskRead) =>
    setClosedTasks(
      (collapsed.has(task.id)
        ? [...collapsed].filter((id) => id !== task.id)
        : [...collapsed, task.id]
      ).join(","),
    );

  return {
    hierarchyById,
    incoming,
    savedRecent,
    planningRows,
    withDraft,
    tasks,
    normallyVisible,
    datedTasks,
    milestones,
    parentTaskIds,
    summaries,
    descendantsOf,
    recentTask,
    toggleTask,
  } as const;
}
function useGanttTargetFocus(
  props: TasksGanttSectionProps,
  model: ReturnType<typeof useGanttTasks>,
  reveal: ReturnType<typeof useGanttReveal>,
  view: ReturnType<typeof useGanttViewport>,
) {
  const { focusTaskId, active = true, isLoading } = props;
  const { hierarchyById } = model;
  const { collapsed, collapsedGroups, setClosedTasks, setClosedGroups } =
    reveal;
  const { layoutReady, focusTitle } = view;
  const target =
    focusTaskId && active ? hierarchyById.get(focusTaskId) : undefined;
  const targetGroup = target ? getPlanningPhaseKey(target) : undefined;
  const targetParents = new Set<number>();
  let parentId = target?.parent_task_id;
  while (parentId && !targetParents.has(parentId)) {
    targetParents.add(parentId);
    parentId = hierarchyById.get(parentId)?.parent_task_id;
  }
  const closedTargetAncestors = [...collapsed].filter((id) =>
    targetParents.has(id),
  );
  const openTasksForTarget = closedTargetAncestors.length
    ? [...collapsed].filter((id) => !targetParents.has(id)).join(",")
    : undefined;
  const openGroupForTarget =
    targetGroup && collapsedGroups.has(targetGroup)
      ? [...collapsedGroups].filter((key) => key !== targetGroup).join(",")
      : undefined;
  const lastFocusedTask = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!focusTaskId || !active) {
      lastFocusedTask.current = undefined;
      return;
    }
    if (
      !targetGroup ||
      isLoading ||
      !layoutReady ||
      lastFocusedTask.current === focusTaskId
    )
      return;
    if (openTasksForTarget !== undefined) setClosedTasks(openTasksForTarget);
    if (openGroupForTarget !== undefined) setClosedGroups(openGroupForTarget);
    if (openTasksForTarget !== undefined || openGroupForTarget !== undefined)
      return;
    const frame = requestAnimationFrame(() => {
      if (focusTitle(focusTaskId)) lastFocusedTask.current = focusTaskId;
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    focusTitle,
    focusTaskId,
    isLoading,
    layoutReady,
    openGroupForTarget,
    openTasksForTarget,
    setClosedGroups,
    setClosedTasks,
    targetGroup,
  ]);
}
function useGanttDependencies(
  view: ReturnType<typeof useGanttViewport>,
  props: TasksGanttSectionProps,
  model: ReturnType<typeof useGanttTasks>,
  reveal: ReturnType<typeof useGanttReveal>,
) {
  const { readOrigin, restoreOrigin, containsTarget } = view;
  const {
    gantt,
    dependencyTasks,
    visibilityScope,
    displayUnit,
    displayStart,
    displayEnd,
    onRangeChange,
  } = props;
  const {
    incoming,
    savedRecent,
    planningRows,
    withDraft,
    tasks,
    normallyVisible,
    hierarchyById,
    datedTasks,
    milestones,
  } = model;
  const { collapsed, collapsedGroups } = reveal;
  const [dependencyEdgeId, setDependencyEdgeId] = useState<number>();
  const [dependencyReveals, setDependencyReveals] = useState<readonly number[]>(
    [],
  );
  const [dependencyLocation, setDependencyLocation] = useState<{
    id: number;
    date?: string | null;
  }>();
  const [dependencyRange, setDependencyRange] = useState<{
    scope: string;
    unit: GanttDisplayUnit;
    range: DateRange;
  }>();
  const dependencyOrigin = useRef<ChartOrigin>(null);

  const [dragRange, setDragRange] = useState<DateRange | null>(null);

  const activateDependency = (id: number, trigger?: HTMLElement) => {
    if (!dependencyOrigin.current)
      dependencyOrigin.current = readOrigin(trigger);

    setDependencyEdgeId(id);
  };
  const clearDependency = useCallback(
    (restore: boolean) => {
      const origin = dependencyOrigin.current;
      dependencyOrigin.current = null;
      setDependencyEdgeId(undefined);
      setDependencyReveals([]);
      setDependencyLocation(undefined);
      setDependencyRange(undefined);
      if (restore && origin) {
        restoreOrigin(origin);
      }
    },
    [restoreOrigin],
  );
  useEffect(() => {
    if (dependencyEdgeId === undefined) return;
    const dismiss = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.key !== "Escape" ||
        event.isComposing ||
        !(target instanceof Element) ||
        !containsTarget(target) ||
        target.closest('[role="dialog"], [role="menu"]')
      )
        return;
      event.preventDefault();
      clearDependency(true);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [containsTarget, clearDependency, dependencyEdgeId]);

  const hasDependencyOrigin = () => dependencyOrigin.current !== null;
  const dependencies = gantt?.dependencies ?? EMPTY_DEPENDENCIES;
  const dependenciesByTask = useMemo(() => {
    const result = new Map<number, TaskDependencyRead[]>();
    for (const edge of dependencies) {
      for (const id of [edge.predecessor_task_id, edge.successor_task_id]) {
        const entries = result.get(id);
        if (entries) entries.push(edge);
        else result.set(id, [edge]);
      }
    }
    return result;
  }, [dependencies]);
  const inspectedEdge = dependencies.find(
    (edge) => edge.id === dependencyEdgeId,
  );
  const inspectedTaskIds = useMemo(
    () =>
      inspectedEdge
        ? new Set([
            inspectedEdge.predecessor_task_id,
            inspectedEdge.successor_task_id,
          ])
        : undefined,
    [inspectedEdge],
  );
  const dependencySnapshot = useMemo(() => {
    const snapshot = new Map(dependencyTasks?.map((task) => [task.id, task]));
    for (const task of incoming) {
      const previous = snapshot.get(task.id);
      if (!previous || previous.version <= task.version)
        snapshot.set(task.id, task);
    }
    const saved = savedRecent && snapshot.get(savedRecent.id);
    if (savedRecent && saved && saved.version < savedRecent.version)
      snapshot.set(savedRecent.id, savedRecent);
    for (const row of Object.values(planningRows)) {
      const task = snapshot.get(row.baseline.id);
      if (task) snapshot.set(task.id, withDraft(task));
    }
    return snapshot;
  }, [dependencyTasks, incoming, savedRecent, planningRows, withDraft]);
  const dependencyWarnings = useMemo(
    () => getGanttDependencyWarnings(dependencySnapshot.values(), dependencies),
    [dependencySnapshot, dependencies],
  );

  const focusLayout = useMemo(() => {
    if (!inspectedTaskIds) return { tasks, collapsed, collapsedGroups };
    const shown = [...tasks];
    const visible = new Set(normallyVisible);
    const openTasks = new Set(collapsed);
    const openGroups = new Set(collapsedGroups);
    for (const endpoint of inspectedTaskIds) {
      if (!visible.has(endpoint) && !dependencyReveals.includes(endpoint))
        continue;
      const visited = new Set<number>();
      let item = dependencySnapshot.get(endpoint);
      while (item && !visited.has(item.id)) {
        visited.add(item.id);
        if (!visible.has(item.id)) {
          shown.push(item);
          visible.add(item.id);
        }
        openGroups.delete(getPlanningPhaseKey(item));
        if (item.id !== endpoint) openTasks.delete(item.id);
        item = item.parent_task_id
          ? (dependencySnapshot.get(item.parent_task_id) ??
            hierarchyById.get(item.parent_task_id))
          : undefined;
      }
    }
    return { tasks: shown, collapsed: openTasks, collapsedGroups: openGroups };
  }, [
    tasks,
    collapsed,
    collapsedGroups,
    inspectedTaskIds,
    dependencyReveals,
    dependencySnapshot,
    hierarchyById,
    normallyVisible,
  ]);

  const rangeContextChanged =
    dependencyRange &&
    (dependencyRange.scope !== visibilityScope ||
      dependencyRange.unit !== displayUnit);
  if (rangeContextChanged) setDependencyRange(undefined);
  const temporaryRange = rangeContextChanged
    ? undefined
    : dependencyRange?.range;
  const range = useMemo(
    () =>
      dragRange ??
      temporaryRange ??
      getGanttDisplayRange(
        getDateRange(datedTasks, milestones),
        displayStart,
        displayEnd,
        getTodayGanttRange(displayUnit),
      ),
    [
      dragRange,
      temporaryRange,
      datedTasks,
      milestones,
      displayStart,
      displayEnd,
      displayUnit,
    ],
  );
  const rangeFromDate = (date: string) => {
    const start = new Date(date);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + getInclusiveDays(range) - 1);
    return { start, end };
  };
  const jumpToDate = (date: string) => {
    const next = rangeFromDate(date);
    setDependencyRange(undefined);
    onRangeChange({ startDate: date, endDate: toCalendarDateInput(next.end) });
  };
  const locateDependencyTask = (task: TaskRead, date?: string | null) => {
    if (!normallyVisible.has(task.id))
      setDependencyReveals((current) =>
        current.includes(task.id) ? current : [...current, task.id],
      );
    if (date && (new Date(date) < range.start || new Date(date) > range.end))
      setDependencyRange({
        scope: visibilityScope,
        unit: displayUnit,
        range: rangeFromDate(date),
      });
    setDependencyLocation({ id: task.id, date });
  };

  const visibleById = useMemo(
    () => new Map(focusLayout.tasks.map((task) => [task.id, task])),
    [focusLayout.tasks],
  );

  return {
    range,
    locateDependencyTask,
    activateDependency,
    clearDependency,
    hasDependencyOrigin,
    dependenciesByTask,
    dependencySnapshot,
    inspectedEdge,
    focusLayout,
    inspectedTaskIds,
    dependencyLocation,
    setDependencyLocation,
    visibleById,
    dragRange,
    setDragRange,
    dependencyWarnings,
    jumpToDate,
    temporaryRange,
    dependencies,
  } as const;
}
function useGanttCalendar(
  view: ReturnType<typeof useGanttViewport>,
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
  model: ReturnType<typeof useGanttTasks>,
) {
  const { user } = view;
  const { projectId, isLoading, displayUnit } = props;
  const { range } = links;
  const { milestones } = model;
  const [calendarTarget, setCalendarTarget] = useState<CalendarEditorTarget>();

  const internal = user?.user_type === "internal";

  const eventsQuery = useListEventsProjectsProjectIdGanttEventsGet(
    projectId,
    {
      start: toCalendarDateInput(range.start),
      end: toCalendarDateInput(range.end),
    },
    { query: { enabled: internal && !isLoading, retry: false } },
  );
  const events = eventsQuery.data ?? EMPTY_EVENTS;
  const assumptions = useListAssumptionsProjectsProjectIdGanttAssumptionsGet(
    projectId,
    { query: { enabled: internal && !isLoading, retry: false } },
  );
  const today = toCalendarDateInput(toCalendarDate(new Date()));
  const affectedIds = new Set(
    (assumptions.data ?? [])
      .filter((item) => isOverdueAssumption(item, today))
      .flatMap((item) => item.task_ids ?? []),
  );
  const visibleMilestones = useMemo(
    () =>
      milestones.filter((milestone) => {
        const date = new Date(milestone.target_date);
        return date >= range.start && date <= range.end;
      }),
    [milestones, range],
  );

  const timelineWidth = getTimelineWidth(range, displayUnit);
  const ganttGridStyle = {
    gridTemplateColumns: `var(--gantt-task-width) minmax(${timelineWidth}px, 1fr)`,
  };

  return {
    internal,
    setCalendarTarget,
    eventsQuery,
    affectedIds,
    ganttGridStyle,
    timelineWidth,
    visibleMilestones,
    events,
    calendarTarget,
  } as const;
}
function useGanttInspector(
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
  view: ReturnType<typeof useGanttViewport>,
  model: ReturnType<typeof useGanttTasks>,
) {
  const {
    projectId,
    planning,
    phases,
    canUpdate,
    estimateStandard,
    effortUnit,
    canReorderPhases,
    onEstimate,
  } = props;
  const {
    locateDependencyTask,
    activateDependency,
    clearDependency,
    hasDependencyOrigin,
    dependenciesByTask,
    dependencySnapshot,
    inspectedEdge,
  } = links;
  const { focusChart } = view;
  const {
    savedRecent,
    hierarchyById,
    incoming,
    planningRows,
    parentTaskIds,
    summaries,
    normallyVisible,
    descendantsOf,
  } = model;
  const { usersById, getTaskUserLabel } = useTaskUserMap(projectId);

  const planningPath = `/projects/joined/${projectId}/planning`;
  const router = useRouter();
  const { withReturn } = useListNavigation(planningPath);

  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [inspectorFocus, setInspectorFocus] = useState<{
    field: GanttInspectorSection;
    request: number;
  }>({ field: "heading", request: 0 });
  const [inspectorIntent, setInspectorIntent] = useState<InspectorIntent>();

  const [estimateRow, setEstimateRow] = useState<TaskRead>();

  const detailTrigger = useRef<HTMLButtonElement | null>(null);

  const finishInspectorIntent = (intent: InspectorIntent) => {
    setInspectorIntent(undefined);
    if (intent.kind === "detail") {
      router.push(intent.href);
    } else if (intent.kind === "locate") {
      setSelectedTaskId(null);
      locateDependencyTask(intent.task, intent.date);
    } else if (intent.kind === "task") {
      if (intent.dependencyId !== undefined)
        activateDependency(
          intent.dependencyId,
          intent.trigger ?? detailTrigger.current ?? undefined,
        );
      else if (intent.field !== "dependencies" && intent.id !== selectedTaskId)
        clearDependency(false);
      if (intent.trigger) detailTrigger.current = intent.trigger;
      setSelectedTaskId(intent.id);
      setInspectorFocus(({ request }) => ({
        field: intent.field,
        request: request + 1,
      }));
    } else {
      setSelectedTaskId(null);
      const restoreDependency = hasDependencyOrigin();
      clearDependency(restoreDependency);
      if (restoreDependency) return;
      requestAnimationFrame(() => {
        const trigger = detailTrigger.current;
        focusChart(trigger, true);
      });
    }
  };
  const guardInspector = (intent: InspectorIntent) => {
    if (selectedTaskId && planning.rows[selectedTaskId]) {
      setInspectorIntent(intent);
      return true;
    }
    return false;
  };
  const hasInspectorDraft =
    selectedTaskId != null && Boolean(planning.rows[selectedTaskId]);
  useEffect(() => {
    if (!hasInspectorDraft) return;
    const guardProjectSwitch = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.download || (link.target && link.target !== "_self"))
        return;
      const url = new URL(link.href, window.location.href);
      const destination = url.pathname.match(
        /^\/projects\/joined\/(\d+)(?:\/|$)/,
      );
      if (
        url.origin !== window.location.origin ||
        !destination ||
        Number(destination[1]) === projectId
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setInspectorIntent({
        kind: "detail",
        href: url.pathname + url.search + url.hash,
      });
    };
    document.addEventListener("click", guardProjectSwitch, true);
    return () =>
      document.removeEventListener("click", guardProjectSwitch, true);
  }, [hasInspectorDraft, projectId]);
  const requestInspector = (intent: InspectorIntent) => {
    if (!guardInspector(intent)) finishInspectorIntent(intent);
  };
  const openTaskDetail = (
    id: number,
    trigger: HTMLButtonElement,
    field: GanttInspectorSection = "heading",
    dependencyId?: number,
  ) => {
    const intent = { kind: "task", id, field, trigger, dependencyId } as const;
    if (selectedTaskId === id) finishInspectorIntent(intent);
    else requestInspector(intent);
  };

  const inspectorTask =
    selectedTaskId == null
      ? undefined
      : savedRecent?.id === selectedTaskId &&
          savedRecent.version >=
            (hierarchyById.get(selectedTaskId)?.version ?? 0)
        ? savedRecent
        : (incoming.find((task) => task.id === selectedTaskId) ??
          hierarchyById.get(selectedTaskId) ??
          planningRows[selectedTaskId]?.baseline);

  const inspector = (
    <>
      {" "}
      {inspectorTask && (
        <GanttTaskInspector
          task={inspectorTask}
          summary={
            parentTaskIds.has(inspectorTask.id)
              ? summaries.get(inspectorTask.id)
              : undefined
          }
          phases={phases}
          planning={planning}
          editable={canUpdate && normallyVisible.has(inspectorTask.id)}
          estimateEditable={
            canUpdate &&
            estimateStandard === "simple" &&
            inspectorTask.estimated_basis === "own"
          }
          effortUnit={effortUnit}
          usersById={usersById}
          assigneeLabel={
            inspectorTask.assignee_id
              ? getTaskUserLabel(inspectorTask.assignee_id)
              : "未割り当て"
          }
          detailHref={withReturn(
            `/projects/joined/${projectId}/tasks/${inspectorTask.id}`,
          )}
          focus={inspectorFocus}
          onClose={() => requestInspector({ kind: "close" })}
          onDetail={(href) => guardInspector({ kind: "detail", href })}
          related={
            <GanttDependencyInspection
              taskId={inspectorTask.id}
              edges={dependenciesByTask.get(inspectorTask.id) ?? []}
              tasks={dependencySnapshot}
              selected={inspectedEdge}
              normallyVisible={normallyVisible}
              detailHref={withReturn(
                `/projects/joined/${projectId}/tasks/${inspectorTask.id}#task-dependencies`,
              )}
              onDetail={(href) => guardInspector({ kind: "detail", href })}
              onSelect={(edge) =>
                activateDependency(edge.id, detailTrigger.current ?? undefined)
              }
              onLocate={(task, date) => {
                if (window.matchMedia(GANTT_INSPECTOR_DESKTOP).matches)
                  locateDependencyTask(task, date);
                else requestInspector({ kind: "locate", task, date });
              }}
            />
          }
          advanced={
            canUpdate &&
            normallyVisible.has(inspectorTask.id) &&
            !planning.rows[inspectorTask.id] ? (
              <div className="flex flex-wrap items-center gap-1">
                <TaskEditableSection
                  key={inspectorTask.id}
                  task={inspectorTask}
                  section="title"
                  label="タスク名を編集"
                  canUpdate
                  presentation="popover"
                >
                  タスク名を編集
                </TaskEditableSection>
                <GanttParentEditor
                  task={inspectorTask}
                  descendants={descendantsOf(inspectorTask.id)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEstimateRow(inspectorTask)}
                >
                  工数見積を開く
                </Button>
              </div>
            ) : undefined
          }
        />
      )}
    </>
  );
  const inspectorDialogs = (
    <>
      {" "}
      <AlertDialog
        open={Boolean(inspectorIntent)}
        onOpenChange={(open) => {
          if (!open) setInspectorIntent(undefined);
        }}
      >
        <GanttUnsavedChanges
          inspectorTask={inspectorTask}
          planning={planning}
          inspectorIntent={inspectorIntent}
          finishInspectorIntent={finishInspectorIntent}
        />
      </AlertDialog>
      <Sheet
        open={Boolean(estimateRow)}
        onOpenChange={(open) => {
          if (!open) setEstimateRow(undefined);
        }}
      >
        <InspectorSheetContent
          preference="task-detail"
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>工数見積</SheetTitle>
          </SheetHeader>
          {estimateRow && (
            <div className="min-h-0 overflow-auto px-3">
              <EstimatePanel
                key={estimateRow.id}
                active
                projectId={projectId}
                task={
                  incoming.find((item) => item.id === estimateRow.id) ??
                  estimateRow
                }
                initialMethod={estimateStandard}
                canUpdate={canUpdate && !planning.rows[estimateRow.id]}
                canConfirm={canUpdate && canReorderPhases}
                onClose={() => setEstimateRow(undefined)}
              />
              {onEstimate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEstimateRow(undefined);
                    onEstimate(estimateRow);
                  }}
                >
                  見積ワークシートを開く
                </Button>
              )}
            </div>
          )}
        </InspectorSheetContent>
      </Sheet>
    </>
  );
  return {
    openTaskDetail,
    getTaskUserLabel,
    usersById,
    withReturn,
    selectedTaskId,
    setEstimateRow,
    guardInspector,
    finishInspectorIntent,
    requestInspector,
    inspector,
    inspectorDialogs,
  } as const;
}
function useGanttCreation(
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
  model: ReturnType<typeof useGanttTasks>,
  reveal: ReturnType<typeof useGanttReveal>,
  detail: ReturnType<typeof useGanttInspector>,
) {
  const {
    onUnscheduledGroupChange,
    unscheduledGroup,
    planning,
    phases,
    canCreate,
    projectId,
    quickOpen,
    canUpdate,
  } = props;
  const { focusChart, scrollToCreate, focusCreate } = view;
  const { tasks, hierarchyById } = model;
  const {
    collapsedGroups,
    setClosedGroups,
    collapsed,
    setClosedTasks,
    revealTask,
  } = reveal;
  const { openTaskDetail } = detail;
  const [inlineCreate, setInlineCreate] = useState<InlineGanttCreateTarget>();
  const [switchCreate, setSwitchCreate] = useState<InlineGanttCreateTarget>();
  const createDirty = useRef(false);
  const createTrigger = useRef<HTMLButtonElement | null>(null);
  const onCreateDraftChange = (dirty: boolean) => {
    createDirty.current = dirty;
  };

  const [draggingUnscheduledTaskId, setDraggingUnscheduledTaskId] = useState<
    number | null
  >(null);
  const [dropDate] = useState(() => createDragSignal<string | null>(null));
  const setHighlightedDropDate = dropDate.set;
  const rememberTrigger = (trigger: HTMLButtonElement) => {
    createTrigger.current = trigger;
  };
  const menuTrigger = () => createTrigger.current;
  const showUnscheduled = (key: string, trigger: HTMLButtonElement) => {
    unscheduledTrigger.current = trigger;
    onUnscheduledGroupChange(key);
  };
  const moreUnscheduled = (key: string, limit: number) =>
    setUnscheduledLimits((previous) => ({
      ...previous,
      [key]: limit + UNSCHEDULED_ROW_BATCH,
    }));

  const closeInlineCreate = () => {
    createDirty.current = false;
    setInlineCreate(undefined);
    const trigger = createTrigger.current;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else focusChart(null, true);
  };
  useEffect(() => {
    if (!inlineCreate) return;
    const frame = requestAnimationFrame(() => scrollToCreate());
    return () => cancelAnimationFrame(frame);
  }, [scrollToCreate, inlineCreate]);

  const unscheduledTrigger = useRef<HTMLButtonElement>(null);

  const [unscheduledLimits, setUnscheduledLimits] = useState<
    Record<string, number>
  >({});

  const unscheduledTasks = useMemo(
    () => tasks.filter(isUnscheduledTask),
    [tasks],
  );
  const unscheduledByPhase = useMemo(() => {
    const result = new Map<string, TaskRead[]>();
    for (const task of unscheduledTasks) {
      const key = getPlanningPhaseKey(task);
      const items = result.get(key);
      if (items) items.push(task);
      else result.set(key, [task]);
    }
    return result;
  }, [unscheduledTasks]);
  const panelTasks = unscheduledGroup
    ? (unscheduledByPhase.get(unscheduledGroup) ?? EMPTY_TASKS)
    : EMPTY_TASKS;

  const startInlineCreate = (target: InlineGanttCreateTarget) => {
    createDirty.current = false;
    setInlineCreate(target);
    setSwitchCreate(undefined);
    const anchor = hierarchyById.get(target.anchorId);
    if (!anchor) return;
    const group = getPlanningPhaseKey(anchor);
    if (collapsedGroups.has(group))
      setClosedGroups(
        [...collapsedGroups].filter((item) => item !== group).join(","),
      );
    if (target.parentTaskId && collapsed.has(target.parentTaskId))
      setClosedTasks(
        [...collapsed].filter((id) => id !== target.parentTaskId).join(","),
      );
  };
  const openInlineCreate = (task: TaskRead, sibling: boolean) => {
    const parent = sibling
      ? hierarchyById.get(task.parent_task_id ?? -1)
      : task;
    const target = {
      anchorId: parent?.id ?? task.id,
      label: parent?.title ?? task.title,
      parentTaskId: parent?.id,
      parentCode: parent?.task_code,
      phaseAssignment: getPlanningPhaseKey(parent ?? task),
    };
    if (
      inlineCreate?.parentTaskId === target.parentTaskId &&
      inlineCreate?.anchorId === target.anchorId
    ) {
      focusCreate();

      return;
    }
    if (inlineCreate && createDirty.current) setSwitchCreate(target);
    else startInlineCreate(target);
  };

  const dropUnscheduledTask = (
    task: TaskRead,
    dropDate: Date,
  ): Promise<unknown> => {
    const startDate = toCalendarDateInput(dropDate);

    setDraggingUnscheduledTaskId(null);
    setHighlightedDropDate(null);
    return planning.commit(task, { startDate, dueDate: startDate });
  };
  const clearUnscheduledDragState = () => {
    setDraggingUnscheduledTaskId(null);
    setHighlightedDropDate(null);
  };

  const phaseLabels = getPlanningPhaseLabels(phases);

  const creationPanels = (
    <>
      {" "}
      <ConfirmDialog
        open={Boolean(switchCreate)}
        onOpenChange={(open) => {
          if (!open) setSwitchCreate(undefined);
        }}
        title="追加先を切り替えますか"
        description="編集中の入力は元の追加先の下書きに保持します。"
        confirmLabel="入力を保持して切り替え"
        onConfirm={() => {
          if (switchCreate) startInlineCreate(switchCreate);
        }}
      />
      {canCreate && (
        <GanttQuickTask
          projectId={projectId}
          planning={planning}
          open={quickOpen}
          onCreated={revealTask}
        />
      )}
      <UnscheduledTasksPanel
        key={unscheduledGroup}
        open={unscheduledGroup !== null}
        groupLabel={
          unscheduledGroup ? phaseLabels.get(unscheduledGroup) : undefined
        }
        tasks={panelTasks}
        isPending={Boolean(planning.pendingDraft)}
        canUpdate={canUpdate}
        getPhaseLabel={(task) =>
          phaseLabels.get(getPlanningPhaseKey(task)) ?? `工程 #${task.phase_id}`
        }
        onEditPlanning={canUpdate ? planning.openEditor : undefined}
        onClose={() => {
          clearUnscheduledDragState();
          onUnscheduledGroupChange(null);
          focusChart(unscheduledTrigger.current);
        }}
        onOpenDetail={openTaskDetail}
        onDragStart={setDraggingUnscheduledTaskId}
        onDragEnd={clearUnscheduledDragState}
        onAddToday={(task) =>
          dropUnscheduledTask(task, toCalendarDate(new Date()))
        }
      />
    </>
  );
  const returnToChart = () => focusChart(null, true);
  return {
    inlineCreate,
    unscheduledLimits,
    phaseLabels,
    dropDate,
    rememberTrigger,
    menuTrigger,
    returnToChart,
    openInlineCreate,
    unscheduledTasks,
    dropUnscheduledTask,
    setHighlightedDropDate,
    creationPanels,
    panelTasks,
    draggingUnscheduledTaskId,
    closeInlineCreate,
    onCreateDraftChange,
    moreUnscheduled,
    unscheduledByPhase,
    showUnscheduled,
  } as const;
}
function useGanttRows(
  creation: ReturnType<typeof useGanttCreation>,
  model: ReturnType<typeof useGanttTasks>,
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
) {
  const { inlineCreate, unscheduledLimits } = creation;
  const { recentTask } = model;
  const { focusTaskId, phases, canCreate } = props;
  const { focusLayout, inspectedTaskIds } = links;
  const selectedAnchorId =
    inlineCreate?.anchorId ?? recentTask?.id ?? focusTaskId;
  const { groups, logicalRows, gridRows } = useMemo(
    () =>
      buildGanttRows({
        tasks: focusLayout.tasks,
        phases,
        collapsed: focusLayout.collapsed,
        collapsedGroups: focusLayout.collapsedGroups,
        unscheduledLimits,
        selectedAnchorId,
        inlineCreate: canCreate ? inlineCreate : undefined,
        inspectedTaskIds,
      }),
    [
      canCreate,
      focusLayout,
      inlineCreate,
      phases,
      selectedAnchorId,
      inspectedTaskIds,
      unscheduledLimits,
    ],
  );

  return { gridRows, groups, logicalRows } as const;
}
function useGanttSheet(
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
  rows: ReturnType<typeof useGanttRows>,
) {
  const { projectId, estimateStandard, active = true } = props;
  const { viewportWidth, mountedLayouts } = view;
  const { gridRows } = rows;
  const [showParentOwn, setShowParentOwn] = useProjectViewPreference<boolean>(
    projectId,
    "gantt-parent-own",
    false,
  );
  const [showActual, setShowActual] = useProjectViewPreference<boolean>(
    projectId,
    "gantt-show-actual",
    false,
  );

  const sheetGrid = useId();
  const [savedSheetWidth, setSavedSheetWidth] =
    useProjectViewPreference<number>(projectId, "gantt-sheet-width", 0);
  const [sheetWidthPreview, setSheetWidthPreview] = useState<number>();

  const [legacyColumns] = useProjectViewPreference<string>(
    projectId,
    "gantt-columns",
    "",
  );
  const migratedColumns = useMemo(() => {
    if (!legacyColumns) return "";
    try {
      const old = JSON.parse(legacyColumns);
      if (!old || typeof old !== "object" || Array.isArray(old)) return "";
      return JSON.stringify({
        phase: ganttColumnDefinitions.phase.width,
        ...(old.status === "hidden" && { progress: "hidden" }),
        ...old,
      });
    } catch {
      return "";
    }
  }, [legacyColumns]);
  const columns = useGridColumnPreferences(
    projectId,
    "gantt-columns-v2",
    ganttColumnDefinitions,
    migratedColumns,
  );

  const methodFields =
    estimateStandard && estimateStandard !== "simple"
      ? sheetFields[estimateStandard]
      : [];
  const estimateWidth = Math.max(
    columns.widths.estimate,
    methodFields.length * 50 + 80,
  );
  const widthFor = (column: GanttColumn) =>
    column === "estimate"
      ? estimateWidth
      : column === "task"
        ? Math.max(180, columns.widths.task)
        : columns.widths[column];
  const totalColumnWidth = columns.visible.reduce(
    (width, column) => width + widthFor(column),
    0,
  );
  const clampSheetWidth = (width: number) =>
    Math.max(392, Math.min(Math.round(viewportWidth * 0.72), width));
  const sheetWidth = sheetWidthPreview ?? (savedSheetWidth || totalColumnWidth);
  const layoutWidth = clampSheetWidth(sheetWidth);
  const methodQueries = useQueries({
    queries:
      active && columns.visible.includes("estimate") && methodFields.length
        ? Array.from({ length: Math.ceil(gridRows.length / 100) }, (_, index) =>
            getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryOptions(
              projectId,
              { task_ids: gridRows.slice(index * 100, (index + 1) * 100) },
              { query: { retry: false } },
            ),
          )
        : [],
  });
  const estimateRows = new Map(
    methodQueries.flatMap((query) =>
      (query.data ?? []).map((item) => [item.task_id, item] as const),
    ),
  );
  const rowLayouts = mountedLayouts;
  return {
    columns,
    showParentOwn,
    setShowParentOwn,
    showActual,
    setShowActual,
    rowLayouts,
    estimateRows,
    widthFor,
    sheetWidth,
    sheetGrid,
    methodFields,
    layoutWidth,
    clampSheetWidth,
    setSheetWidthPreview,
    setSavedSheetWidth,
  } as const;
}
function renderGanttToolbar(
  props: TasksGanttSectionProps,
  sheet: ReturnType<typeof useGanttSheet>,
  calendar: ReturnType<typeof useGanttCalendar>,
  links: ReturnType<typeof useGanttDependencies>,
  rows: ReturnType<typeof useGanttRows>,
  reveal: ReturnType<typeof useGanttReveal>,
  view: ReturnType<typeof useGanttViewport>,
) {
  const {
    controls,
    effortUnit,
    setEffortUnit,
    canUpdate,
    planning,
    projectId,
    phases,
    canReorder = true,
  } = props;
  const {
    columns,
    showParentOwn,
    setShowParentOwn,
    showActual,
    setShowActual,
  } = sheet;
  const { internal, setCalendarTarget, eventsQuery } = calendar;
  const { range } = links;
  const { gridRows, groups } = rows;
  const { collapsedGroups, setClosedGroups, setClosedTasks } = reveal;
  const { focusStart, focusChart } = view;
  const toolbar = (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      aria-label="ガントの操作"
    >
      {controls}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="ガントの表示と操作"
            className="@max-[15rem]/main:w-full"
          >
            <EllipsisIcon />
            <span className="hidden sm:@min-[38rem]/main:inline @max-[15rem]/main:inline">
              表示・操作
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="ガントの表示と操作"
          className="max-h-[min(75dvh,34rem)] w-[min(26rem,calc(100vw-1.5rem))] gap-3 overflow-y-auto [&_select]:max-w-full"
        >
          <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
            <legend className="mb-2 text-xs font-semibold">表示</legend>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <GridColumnSettings
                {...columns}
                onWidth={(id, width) =>
                  columns.onWidth(
                    id,
                    id === "task" ? Math.max(180, width) : width,
                  )
                }
              />
              <select
                className="h-8 rounded-md border bg-background px-2 text-xs"
                aria-label="親タスクの表示"
                value={showParentOwn ? "own" : "aggregate"}
                onChange={(event) =>
                  setShowParentOwn(event.target.value === "own")
                }
              >
                <option value="aggregate">親の集約期間</option>
                <option value="own">親の自己予定</option>
              </select>
            </div>
            <select
              className="h-8 rounded-md border bg-background px-2 text-xs"
              aria-label="工数の表示単位"
              value={effortUnit}
              onChange={(event) =>
                setEffortUnit(
                  event.target.value === "minutes" ? "minutes" : "hours",
                )
              }
            >
              <option value="hours">時間</option>
              <option value="minutes">分</option>
              <option value="days" disabled>
                人日（換算設定なし）
              </option>
            </select>
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={showActual}
                onChange={(event) => setShowActual(event.target.checked)}
              />
              実績期間
            </label>
          </fieldset>
          <fieldset className="flex min-w-0 flex-wrap items-center gap-2 border-t pt-2">
            <legend className="mb-1 text-xs font-semibold">操作</legend>
            {canUpdate && (
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    !planning.canUndo ||
                    planning.batch.isPending ||
                    planning.batch.unknown
                  }
                  onClick={planning.undo}
                >
                  元に戻す
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    !planning.canRedo ||
                    planning.batch.isPending ||
                    planning.batch.unknown
                  }
                  onClick={planning.redo}
                >
                  やり直す
                </Button>
              </div>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" size="sm" variant="outline">
                  工数集計
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[min(40rem,calc(100vw-1.5rem))] space-y-2"
              >
                <GanttEffortOverview projectId={projectId} phases={phases} />
              </PopoverContent>
            </Popover>
            {internal && (
              <GanttWorkbookDialog
                projectId={projectId}
                start={toCalendarDateInput(range.start)}
                end={toCalendarDateInput(range.end)}
                rows={gridRows}
                hasUnsaved={Boolean(
                  Object.keys(planning.rows).length ||
                  planning.batch.unknown ||
                  planning.batch.isPending,
                )}
              />
            )}
            {internal && canUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarTarget({
                    date: toCalendarDateInput(toCalendarDate(new Date())),
                  })
                }
              >
                予定を追加
              </Button>
            )}
            {eventsQuery.error && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void eventsQuery.refetch()}
              >
                予定を再取得
              </Button>
            )}
            {canUpdate && !canReorder && (
              <span className="sr-only text-xs text-muted-foreground sm:not-sr-only">
                絞り込み中は並べ替えできません
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const allClosed = groups.every((group) =>
                  collapsedGroups.has(group.key),
                );
                setClosedGroups(
                  allClosed ? "" : groups.map((group) => group.key).join(","),
                );
                if (allClosed) setClosedTasks("");
              }}
            >
              {groups.length > 0 &&
              groups.every((group) => collapsedGroups.has(group.key))
                ? "すべて展開"
                : "すべて閉じる"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                focusStart();
              }}
            >
              期間の先頭へ
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="sr-only focus:not-sr-only sm:not-sr-only"
              onClick={() => focusChart()}
            >
              日程表にフォーカス
            </Button>
          </fieldset>
        </PopoverContent>
      </Popover>
    </div>
  );
  return { toolbar } as const;
}
function useGanttRowNavigation(
  rows: ReturnType<typeof useGanttRows>,
  creation: ReturnType<typeof useGanttCreation>,
  links: ReturnType<typeof useGanttDependencies>,
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
) {
  const { logicalRows } = rows;
  const { inlineCreate } = creation;
  const { dependencyLocation, range, setDependencyLocation } = links;
  const { isLoading, displayUnit } = props;
  const { layoutReady, focusDependency } = view;
  const { positioned, totalHeight, taskPositions, revealGridRow } =
    useGanttPositions(view, logicalRows, inlineCreate);

  useEffect(() => {
    if (!dependencyLocation || isLoading || !layoutReady) return;
    const { id, date } = dependencyLocation;
    if (!revealGridRow(id)) return;
    const frame = requestAnimationFrame(() => {
      if (focusDependency(id, date, range)) setDependencyLocation(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [
    focusDependency,
    setDependencyLocation,
    dependencyLocation,
    displayUnit,
    isLoading,
    layoutReady,
    range,
    revealGridRow,
  ]);

  return { revealGridRow, taskPositions, positioned, totalHeight } as const;
}
function useGanttEditing(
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
    statuses,
    toggleSelection,
    tableGrid,
    bulkActions,
    gridViewport,
    selectVisible,
    editDialogs,
  } as const;
}
function useGanttOrdering(
  props: TasksGanttSectionProps,
  editing: ReturnType<typeof useGanttEditing>,
  rows: ReturnType<typeof useGanttRows>,
  links: ReturnType<typeof useGanttDependencies>,
  creation: ReturnType<typeof useGanttCreation>,
  reveal: ReturnType<typeof useGanttReveal>,
  detail: ReturnType<typeof useGanttInspector>,
  model: ReturnType<typeof useGanttTasks>,
) {
  const { projectId, planning, phases, canUpdate, canReorder = true } = props;
  const { selection, selectedTasks, phaseTransfer, batch } = editing;
  const { groups } = rows;
  const { dragRange, setDragRange, range } = links;
  const { phaseLabels } = creation;
  const { revealTask } = reveal;
  const { openTaskDetail } = detail;
  const { parentTaskIds } = model;
  const order = useGanttOrder(projectId);

  const [draggedRow, setDraggedRow] = useState<number>();
  const [phaseSignal] = useState(() =>
    createDragSignal<
      | {
          task: TaskRead;
          destination: string | null;
          count: number;
          blocked?: string;
        }
      | undefined
    >(undefined),
  );

  const [phaseMoveTarget, setPhaseMoveTarget] = useState<{
    tasks: TaskRead[];
    destination: string;
    anchor: number;
  }>();

  const phaseMoveSelection = (task: TaskRead) => {
    const items = selection.checked.has(task.id) ? selectedTasks : [task];
    const samePhase = items.every(
      (item) => getPlanningPhaseKey(item) === getPlanningPhaseKey(task),
    );
    const blocked =
      items.length > 100
        ? "一度に移動できるのは100件までです。"
        : !samePhase
          ? "同じ工程内のタスクを選択してください。"
          : items.some(({ id }) => planning.rows[id])
            ? "編集中の行の変更を先に確定してください。"
            : undefined;
    return { items, blocked };
  };

  const phaseByKey = new Map(
    phases.map((phase) => [`phase:${phase.id}`, phase]),
  );
  const displayedPhaseIds = groups.flatMap((group) => {
    const id = phaseByKey.get(group.key)?.id;
    return id === undefined ? [] : [id];
  });
  const getOrderControl = (
    kind: "phase" | "task",
    group: string,
    id: number,
    label: string,
    ids: number[],
    canChangePhase = false,
  ): GanttOrderControl | undefined => {
    if (ids.length < 2 && !canChangePhase) return;
    const index = ids.indexOf(id);
    return {
      id,
      group,
      label,
      previous: index >= 0 ? ids[index - 1] : undefined,
      next: index >= 0 ? ids[index + 1] : undefined,
      disabled: order.isPending || Boolean(dragRange),
      save: (move, name, trigger) =>
        order.mutate({ kind, move, label: name, trigger }),
    };
  };

  const moveToPhase = async (task: TaskRead, destination: string) => {
    if (
      !canUpdate ||
      planning.rows[task.id] ||
      planning.pendingDraft ||
      phaseTransfer.busy ||
      phaseTransfer.uncertain ||
      batch.isPending ||
      batch.unknown ||
      destination === getPlanningPhaseKey(task) ||
      !phaseLabels.has(destination) ||
      phaseByKey.get(destination)?.archived_at
    )
      return;
    const saved = await planning.commit(task, { phaseAssignment: destination });
    if (saved) revealTask(saved, true);
  };

  const taskOrder = (
    task: TaskRead,
    siblings: number[],
    rowEditable: boolean,
  ) => {
    const parentId = task.parent_task_id ?? null;
    const taskPhaseKey = getPlanningPhaseKey(task);
    const siblingKey = `${taskPhaseKey}:${parentId ?? "root"}`;
    const canChangePhase =
      rowEditable &&
      !planning.rows[task.id] &&
      !planning.pendingDraft &&
      !phaseTransfer.busy &&
      !phaseTransfer.uncertain &&
      !batch.isPending &&
      !batch.unknown &&
      phases.some(
        (phase) => !phase.archived_at && `phase:${phase.id}` !== taskPhaseKey,
      );
    const orderControl =
      rowEditable && (canReorder || canChangePhase)
        ? getOrderControl(
            "task",
            `task:${siblingKey}`,
            task.id,
            task.title,
            canReorder ? siblings : [],
            canChangePhase,
          )
        : undefined;
    const phaseMove: GanttOrderControl["phaseMove"] = canChangePhase
      ? {
          source: taskPhaseKey,
          open: (trigger) => openTaskDetail(task.id, trigger, "phase"),
          onTarget: (destination) => {
            const { items, blocked } = phaseMoveSelection(task);
            const previous = phaseSignal.read();
            if (
              previous &&
              previous.task === task &&
              previous.destination === destination &&
              previous.count === items.length &&
              previous.blocked === blocked
            )
              return;
            phaseSignal.set(
              destination === undefined
                ? undefined
                : { task, destination, count: items.length, blocked },
            );
          },
          save: (destination) => {
            const { items, blocked } = phaseMoveSelection(task);
            if (blocked) {
              toast.info(blocked);
              return;
            }
            if (items.length > 1 || parentTaskIds.has(task.id))
              setPhaseMoveTarget({
                tasks: items,
                destination,
                anchor: task.id,
              });
            else void moveToPhase(task, destination);
          },
        }
      : undefined;
    return { orderControl, phaseMove };
  };
  const dragTask = (task: TaskRead, active: boolean) => {
    setDragRange(active ? range : null);
    setDraggedRow(active ? task.id : undefined);
  };
  const orderDialog = (
    <AlertDialog
      open={Boolean(phaseMoveTarget)}
      onOpenChange={(open) => {
        if (!open && !phaseTransfer.busy) setPhaseMoveTarget(undefined);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>所属工程を変更</AlertDialogTitle>
          <AlertDialogDescription>
            {phaseMoveTarget?.tasks.length}件を「
            {phaseMoveTarget && phaseLabels.get(phaseMoveTarget.destination)}
            」へ移動します。選んだタスクが対象です。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
          {phaseMoveTarget?.tasks.map((task) => (
            <li key={task.id}>
              {task.task_code} {task.title}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={phaseTransfer.busy}>
            取消
          </AlertDialogCancel>
          <Button
            type="button"
            disabled={
              !phaseMoveTarget || phaseTransfer.busy || phaseTransfer.uncertain
            }
            onClick={async () => {
              if (!phaseMoveTarget) return;
              const { tasks, destination, anchor } = phaseMoveTarget;
              if (tasks.length === 1) {
                setPhaseMoveTarget(undefined);
                await moveToPhase(tasks[0], destination);
              } else {
                const moved = await phaseTransfer.move(tasks, destination);
                setPhaseMoveTarget(undefined);
                const active = moved?.find(({ id }) => id === anchor);
                if (active) revealTask(active, true);
              }
            }}
          >
            {phaseTransfer.busy ? "変更中" : "工程を変更"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  const orderFeedback = (
    <>
      <DragLayer source={phaseSignal}>
        {(phaseDrag) => (
          <>
            {" "}
            {phaseDrag && (
              <p
                className="pointer-events-none absolute start-2 top-10 z-40 rounded-md border border-primary/25 bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm"
                role="status"
                data-gantt-drag-status=""
              >
                工程変更 · {phaseDrag.task.task_code} {phaseDrag.task.title}（
                {phaseDrag.count}件） ·{" "}
                {phaseLabels.get(getPlanningPhaseKey(phaseDrag.task))}
                {phaseDrag.destination &&
                  ` → ${phaseLabels.get(phaseDrag.destination)}`}
                {phaseDrag.destination === getPlanningPhaseKey(phaseDrag.task)
                  ? "（同じ工程です）"
                  : phaseDrag.destination &&
                      phaseByKey.get(phaseDrag.destination)?.archived_at
                    ? "（アーカイブ済みの工程です）"
                    : !phaseDrag.destination && " · 工程の見出しにドロップ"}
                {phaseDrag.blocked && ` · ${phaseDrag.blocked}`}
              </p>
            )}
          </>
        )}
      </DragLayer>{" "}
      {phaseTransfer.uncertain && (
        <div className="flex items-center gap-2 text-xs" role="status">
          工程変更の結果を確認してください
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={phaseTransfer.busy}
            onClick={() => void phaseTransfer.check()}
          >
            現在の所属を確認
          </Button>
        </div>
      )}
    </>
  );
  return {
    draggedRow,
    taskOrder,
    dragTask,
    orderDialog,
    orderFeedback,
    phaseByKey,
    getOrderControl,
    displayedPhaseIds,
  } as const;
}
function getGanttRetention(
  view: ReturnType<typeof useGanttViewport>,
  ordering: ReturnType<typeof useGanttOrdering>,
  props: TasksGanttSectionProps,
  model: ReturnType<typeof useGanttTasks>,
  links: ReturnType<typeof useGanttDependencies>,
  windowing: ReturnType<typeof useGanttRowNavigation>,
  creation: ReturnType<typeof useGanttCreation>,
) {
  const { focusedRow, focusedGroup } = view;
  const { draggedRow } = ordering;
  const { focusTaskId } = props;
  const { recentTask } = model;
  const { dependencyLocation } = links;
  const { taskPositions, positioned } = windowing;
  const { inlineCreate } = creation;
  const retained = new Set<number>();
  for (const id of [
    focusedRow,
    draggedRow,
    focusTaskId,
    recentTask?.id,
    dependencyLocation?.id,
  ]) {
    const position = id === undefined ? undefined : taskPositions.get(id);
    if (position) retained.add(position.index);
  }
  if (inlineCreate) {
    const create = positioned.find(({ row }) => row.kind === "create");
    if (create) retained.add(create.index);
  }
  if (focusedGroup) {
    const group = positioned.find(
      ({ row }) => row.kind === "group" && row.key === focusedGroup,
    );
    if (group) retained.add(group.index);
  }

  return { retained } as const;
}
function GanttTaskEntry({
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

  const {
    isLoading,
    controls,
    canUpdate,
    effortUnit,
    displayUnit,
    onMilestoneSelect,
    projectId,
    planning,
    canReorder = true,
    canReorderPhases,
    unscheduledGroup,
    canCreate,
  } = props;
  const {
    orderDialog,
    orderFeedback,
    phaseByKey,
    getOrderControl,
    displayedPhaseIds,
  } = ordering;
  const {
    creationPanels,
    dropDate,
    panelTasks,
    draggingUnscheduledTaskId,
    dropUnscheduledTask,
    setHighlightedDropDate,
    closeInlineCreate,
    onCreateDraftChange,
    moreUnscheduled,
    unscheduledByPhase,
    showUnscheduled,
  } = creation;
  const { toolbar } = actionsBar;
  const { bulkActions, gridViewport, selection, selectVisible, editDialogs } =
    editing;
  const {
    inspectedEdge,
    dependencySnapshot,
    temporaryRange,
    clearDependency,
    range,
    dependencies,
  } = links;
  const {
    syncViewport,
    captureFocus,
    gridHeader,
    desktopHeader,
    rowBody,
    scroll,
    inputRow,
  } = view;
  const {
    columns,
    widthFor,
    sheetWidth,
    sheetGrid,
    showParentOwn,
    showActual,
    methodFields,
    layoutWidth,
    clampSheetWidth,
    setSheetWidthPreview,
    setSavedSheetWidth,
  } = sheet;
  const { logicalRows, gridRows } = rows;
  const {
    timelineWidth,
    ganttGridStyle,
    visibleMilestones,
    internal,
    events,
    setCalendarTarget,
    calendarTarget,
  } = calendar;
  const { tasks, parentTaskIds } = model;
  const { taskPositions, totalHeight, positioned } = windowing;
  const {
    selectedTaskId,
    finishInspectorIntent,
    requestInspector,
    inspector,
    inspectorDialogs,
  } = detail;
  const { retained } = retention;

  const { revealTask, setClosedGroups, collapsedGroups } = reveal;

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

      {inspectedEdge && (
        <div
          className="flex items-center justify-between gap-2 rounded-sm bg-primary/10 px-2 text-xs"
          data-gantt-dependency-focus=""
        >
          <span>
            依存関係を確認中 ·{" "}
            {dependencySnapshot.get(inspectedEdge.predecessor_task_id)
              ?.task_code ?? "先行"}{" "}
            →{" "}
            {dependencySnapshot.get(inspectedEdge.successor_task_id)
              ?.task_code ?? "後続"}
            {temporaryRange && (
              <>
                {" · 一時表示 "}
                {ganttDateLabel(toCalendarDateInput(temporaryRange.start))}〜
                {ganttDateLabel(toCalendarDateInput(temporaryRange.end))}
              </>
            )}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => clearDependency(true)}
          >
            強調を解除
          </Button>
        </div>
      )}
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
          onKeyDown={(event) => {
            if (
              event.target !== event.currentTarget ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              event.currentTarget.scrollTo({
                left:
                  event.key === "Home" ? 0 : event.currentTarget.scrollWidth,
              });
            }
          }}
          className="@container min-w-0 flex-1 max-h-[min(75dvh,60rem)] overflow-auto rounded-md border data-[gantt-reordering]:cursor-grabbing [--gantt-task-width:min(16rem,68cqi)] @min-[50rem]:[--gantt-task-width:min(var(--gantt-column-width),72cqi)] focus-visible:outline-2 focus-visible:outline-ring"
          style={
            {
              "--gantt-columns": columns.visible
                .map((column) => {
                  if (column === "selection") return "32px";
                  if (column === "wbs") return "58px";
                  if (column === "start" || column === "end")
                    return `minmax(80px,${widthFor(column)}fr)`;
                  return `minmax(${column === "task" ? 180 : 0}px,${widthFor(column)}fr)`;
                })
                .join(" "),
              "--gantt-column-width": `${sheetWidth}px`,
            } as CSSProperties
          }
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
            <div
              ref={gridHeader}
              role="row"
              aria-rowindex={1}
              className="sticky top-0 z-30 grid border-b bg-muted text-xs font-medium text-foreground"
              style={ganttGridStyle}
            >
              <div
                ref={desktopHeader}
                className={cn(
                  "sticky left-0 z-10 hidden grid-rows-[1fr_auto] items-end border-r bg-muted @min-[50rem]:grid",
                  GANTT_COLUMNS,
                )}
              >
                <div className="col-span-full flex min-w-0 flex-wrap items-center gap-x-3 px-2 py-1 text-[11px]">
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-block w-4",
                        showParentOwn
                          ? "h-1.5 rounded-sm bg-muted-foreground"
                          : "h-2 rounded-sm border border-s-2 border-muted-foreground/70 bg-muted-foreground/15",
                      )}
                    />
                    {showParentOwn ? "親の自己予定" : "親の集約期間"}
                  </span>
                  <span>
                    <span
                      aria-hidden="true"
                      className="mr-1 inline-block h-1.5 w-4 rounded-sm bg-muted-foreground"
                    />
                    自己予定
                  </span>
                  {showActual && <span>実績期間</span>}
                  <span className="text-[var(--status-danger-fg)]">│ 今日</span>
                  <span>土日・休日</span>
                  <span className="ml-auto tabular-nums">
                    {gridRows.length}件表示
                  </span>
                </div>
                {columns.columns
                  .filter((column) => column.visible)
                  .map((column) => (
                    <span
                      key={column.id}
                      role="columnheader"
                      className="truncate px-1.5 py-1"
                    >
                      {column.id === "selection" && canUpdate && (
                        <input
                          type="checkbox"
                          className="mr-2 size-3 accent-primary"
                          aria-label="表示中のタスクをすべて選択"
                          checked={selection.hasAll}
                          onChange={(event) => {
                            selectVisible(event.target.checked);
                          }}
                        />
                      )}
                      {column.id === "estimate" && methodFields.length ? (
                        <span
                          className="grid items-end gap-1"
                          style={{
                            gridTemplateColumns: `repeat(${methodFields.length},minmax(0,1fr)) 4.5rem`,
                          }}
                        >
                          {methodFields.map((field) => (
                            <span
                              key={field}
                              className="truncate"
                              title={sheetLabels[field]}
                            >
                              {sheetLabels[field]}
                            </span>
                          ))}
                          <span>算出（{ganttEffortLabel(effortUnit)}）</span>
                        </span>
                      ) : column.id === "selection" ? (
                        <span className="sr-only">行選択</span>
                      ) : [
                          "estimate",
                          "planned",
                          "actual",
                          "remaining",
                        ].includes(column.id) ? (
                        `${column.label}（${ganttEffortLabel(effortUnit)}）`
                      ) : (
                        column.label
                      )}
                    </span>
                  ))}
                <GridColumnResizeHandle
                  label="ガント表の幅"
                  width={layoutWidth}
                  clamp={clampSheetWidth}
                  onPreview={setSheetWidthPreview}
                  onResize={setSavedSheetWidth}
                />
              </div>
              <span
                role="columnheader"
                className="sticky left-0 z-10 flex items-end border-r bg-muted px-2 py-2 @min-[50rem]:hidden"
              >
                WBS / タスク
              </span>
              <DragLayer source={dropDate}>
                {(highlightedDropDate) => (
                  <GanttTimelineHeader
                    range={range}
                    displayUnit={displayUnit}
                    milestones={visibleMilestones}
                    events={internal ? events : undefined}
                    onCalendarEdit={
                      internal && canUpdate ? setCalendarTarget : undefined
                    }
                    highlightedDropDate={highlightedDropDate}
                    canUpdate={canUpdate}
                    onMilestoneSelect={onMilestoneSelect}
                  />
                )}
              </DragLayer>
            </div>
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
              <GanttDependencyLines
                rows={taskPositions}
                width={timelineWidth}
                height={totalHeight}
                range={range}
                tasks={dependencySnapshot}
                edges={dependencies}
                hiddenParentPlans={showParentOwn ? undefined : parentTaskIds}
                selectedTaskIds={selection.checked}
                focusedEdgeId={inspectedEdge?.id}
                onInspect={(edge) => {
                  const id = taskPositions.has(edge.predecessor_task_id)
                    ? edge.predecessor_task_id
                    : edge.successor_task_id;
                  const intent = {
                    kind: "task",
                    id,
                    field: "dependencies",
                    dependencyId: edge.id,
                  } as const;
                  if (selectedTaskId === id) finishInspectorIntent(intent);
                  else requestInspector(intent);
                }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 border-b"
                style={{
                  left: "var(--gantt-task-width)",
                  backgroundImage:
                    "linear-gradient(to right, var(--border) 1px, transparent 1px)",
                  backgroundSize: `calc(100% / ${getInclusiveDays(range)}) 100%`,
                }}
              >
                <WeekendBands range={range} />
                {[
                  ...new Set(
                    events.flatMap((event) =>
                      event.kind === "holiday" ? [event.event_date] : [],
                    ),
                  ),
                ].map((day) => (
                  <div
                    key={day}
                    className="absolute inset-y-0 bg-primary/10"
                    style={getDateColumnStyle(day, range)}
                  />
                ))}
                <GanttMilestoneLines
                  milestones={visibleMilestones}
                  range={range}
                />
                <TodayLine range={range} />
              </div>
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
                    } else if (row.kind === "create") {
                      content = (
                        <div
                          ref={inputRow}
                          role="row"
                          aria-rowindex={index + 2}
                        >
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
                              未日程をさらに表示（残り {rows?.remaining ?? 0}{" "}
                              件）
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
                      const totalUnscheduled =
                        unscheduledByPhase.get(group.key)?.length ?? 0;
                      const expanded = rows !== null;
                      const start = phase?.planned_start_date;
                      const end = phase?.planned_end_date;
                      const periodBar =
                        start && end && start <= end
                          ? getTimelineBarStyle(
                              new Date(start),
                              new Date(end),
                              range,
                            )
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
                                phase ||
                                group.key === "shared" ||
                                group.key === "unclassified"
                                  ? group.key
                                  : undefined
                              }
                              data-gantt-phase-archived={Boolean(
                                phase?.archived_at,
                              )}
                              className="sticky left-0 z-10 flex h-[27px] min-w-0 items-center gap-0.5 border-r bg-muted px-2 data-[gantt-phase-active=true]:bg-primary/15 data-[gantt-phase-active=true]:ring-1 data-[gantt-phase-active=true]:ring-inset data-[gantt-phase-active=true]:ring-primary data-[gantt-phase-active=disabled]:cursor-not-allowed"
                            >
                              {orderControl && (
                                <GanttOrderHandle {...orderControl} />
                              )}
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
                                  <span className="truncate">
                                    {group.label}
                                  </span>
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
                                    showUnscheduled(
                                      group.key,
                                      event.currentTarget,
                                    );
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
                              {periodLabel && (
                                <span className="sr-only">{periodLabel}</span>
                              )}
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

      {calendarTarget && (
        <CalendarEventDialog
          projectId={projectId}
          target={calendarTarget}
          onClose={() => setCalendarTarget(undefined)}
        />
      )}
      {editDialogs}
    </div>
  );
}

function useGanttCollapse(projectId: number) {
  const [closedGroups, setClosedGroups] = useProjectViewPreference<string>(
    projectId,
    "gantt-closed-groups",
    "",
  );
  const [closedTasks, setClosedTasks] = useProjectViewPreference<string>(
    projectId,
    "gantt-closed-tasks",
    "",
  );
  const collapsedGroups = useMemo(
    () => closedPhaseKeys(closedGroups),
    [closedGroups],
  );
  const collapsed = useMemo(() => closedTaskIds(closedTasks), [closedTasks]);

  return { setClosedGroups, setClosedTasks, collapsedGroups, collapsed };
}

function GanttUnsavedChanges({
  inspectorTask,
  planning,
  inspectorIntent,
  finishInspectorIntent,
}: {
  inspectorTask: TaskRead | undefined;
  planning: TaskPlanningController;
  inspectorIntent: InspectorIntent | undefined;
  finishInspectorIntent: (intent: InspectorIntent) => void;
}) {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>編集中の変更があります</AlertDialogTitle>
        <AlertDialogDescription>
          続行する前に変更を保存するか、入力を取り消してください。
        </AlertDialogDescription>
        {inspectorTask && planning.rows[inspectorTask.id]?.message && (
          <p className="text-xs text-destructive" role="status">
            {planning.rows[inspectorTask.id].message}
          </p>
        )}
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>編集を続ける</AlertDialogCancel>
        <Button
          type="button"
          variant="outline"
          disabled={
            !inspectorTask ||
            planning.rows[inspectorTask.id]?.status === "pending" ||
            planning.rows[inspectorTask.id]?.status === "unknown"
          }
          onClick={() => {
            if (!inspectorTask || !inspectorIntent) return;
            planning.discard(inspectorTask.id);
            finishInspectorIntent(inspectorIntent);
          }}
        >
          破棄して続行
        </Button>
        <Button
          type="button"
          disabled={
            !inspectorTask ||
            ["pending", "unknown", "conflict"].includes(
              planning.rows[inspectorTask.id]?.status ?? "",
            )
          }
          onClick={async () => {
            if (!inspectorTask || !inspectorIntent) return;
            if (await planning.save(inspectorTask, { inlineFeedback: true }))
              finishInspectorIntent(inspectorIntent);
          }}
        >
          保存して続行
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
