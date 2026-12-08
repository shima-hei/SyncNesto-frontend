"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronDownIcon, ChevronRightIcon, EllipsisIcon } from "lucide-react";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GridColumnSettings } from "@/components/shared/grids/grid-column-settings";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import { Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useGridColumnPreferences } from "@/hooks/use-grid-column-preferences";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { useScrollRegionPosition } from "@/hooks/use-scroll-region-position";
import { useAuth } from "@/features/auth/providers/auth-provider";
import type {
  GanttResponse,
  GanttPlanningConfirmation,
  MilestoneRead,
  PhaseListItem,
  ProjectEstimateStandard,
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
import { TaskDetailSheet } from "./task-detail-sheet";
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
import { GanttChildQuickRow, GanttTaskRow } from "../gantt/gantt-task-row";
import { sheetFields, sheetLabels } from "../../lib/estimate-worksheet";
import { positionGanttRows, windowGanttRows } from "../../lib/gantt-row-window";
import {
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
const UNSCHEDULED_ROW_BATCH = 20;

export function TasksGanttSection({
  projectId,
  controls,
  gantt,
  rangeTasks,
  hierarchyTasks,
  dependencyTasks,
  phases,
  canCreate,
  quickOpen,
  effortUnit,
  setEffortUnit,
  visibilityScope,
  isLoading,
  displayUnit,
  displayStart,
  displayEnd,
  canUpdate,
  canReorder = true,
  canReorderPhases,
  planning,
  unscheduledGroup,
  onUnscheduledGroupChange,
  onEstimate,
  active = true,
  focusTaskId,
  estimateStandard,
  onMilestoneSelect,
}: TasksGanttSectionProps) {
  const planningPath = `/projects/joined/${projectId}/planning`;
  const { withReturn } = useListNavigation(planningPath);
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
    () => new Set(closedGroups.split(",").filter(Boolean)),
    [closedGroups],
  );
  const collapsed = useMemo(
    () => new Set(closedTasks.split(",").filter(Boolean).map(Number)),
    [closedTasks],
  );
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [estimateRow, setEstimateRow] = useState<TaskRead>();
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
  const [inlineCreate, setInlineCreate] = useState<InlineGanttCreateTarget>();
  const [switchCreate, setSwitchCreate] = useState<InlineGanttCreateTarget>();
  const createDirty = useRef(false);
  const createTrigger = useRef<HTMLButtonElement | null>(null);
  const onCreateDraftChange = (dirty: boolean) => {
    createDirty.current = dirty;
  };
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const sheetGrid = useId();
  const [savedSheetWidth, setSavedSheetWidth] =
    useProjectViewPreference<number>(projectId, "gantt-sheet-width", 0);
  const [sheetWidthPreview, setSheetWidthPreview] = useState<number>();
  const openTaskDetail = (taskId: number, trigger: HTMLButtonElement) => {
    detailTrigger.current = trigger;
    setSelectedTaskId(taskId);
  };
  const [draggingUnscheduledTaskId, setDraggingUnscheduledTaskId] = useState<
    number | null
  >(null);
  const [highlightedDropDate, setHighlightedDropDate] = useState<string | null>(
    null,
  );
  const [dragRange, setDragRange] = useState<DateRange | null>(null);
  const { usersById, getTaskUserLabel } = useTaskUserMap(projectId);
  const columns = useGridColumnPreferences(
    projectId,
    "gantt-columns",
    ganttColumnDefinitions,
  );
  const order = useGanttOrder(projectId);
  const { user } = useAuth();
  const internal = user?.user_type === "internal";
  const [calendarTarget, setCalendarTarget] = useState<CalendarEditorTarget>();
  const [paste, setPaste] = useState<ReturnType<typeof pasteGanttPlans>>();
  const [confirmation, setConfirmation] = useState<GanttPlanningConfirmation>();
  const { batch } = planning;
  const statuses = useBulkUpdateTasks(projectId);
  const previewPlan = async (edits: ReturnType<typeof pasteGanttPlans>) => {
    if (planning.isSavingRow) {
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
  const desktopHeader = useRef<HTMLDivElement>(null);
  const gridHeader = useRef<HTMLDivElement>(null);
  const rowBody = useRef<HTMLDivElement>(null);
  const inputRow = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({
    top: 0,
    height: 620,
    width: 1320,
  });
  const [focusedRow, setFocusedRow] = useState<number>();
  const [focusedGroup, setFocusedGroup] = useState<string>();
  const [draggedRow, setDraggedRow] = useState<number>();
  const [inlineHeight, setInlineHeight] = useState(78);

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
  const closeInlineCreate = () => {
    createDirty.current = false;
    setInlineCreate(undefined);
    const trigger = createTrigger.current;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else chartRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!inlineCreate) return;
    const frame = requestAnimationFrame(() =>
      chartRef.current
        ?.querySelector("[data-gantt-create-row]")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [chartRef, inlineCreate]);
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
  const syncViewport = (region: HTMLDivElement) => {
    const body = rowBody.current;
    const top = Math.max(
      0,
      body
        ? region.getBoundingClientRect().top - body.getBoundingClientRect().top
        : 0,
    );
    const height = region.clientHeight || 620;
    const width = region.clientWidth || 1320;
    setViewport((previous) =>
      previous.top === top &&
      previous.height === height &&
      previous.width === width
        ? previous
        : { top, height, width },
    );
  };
  useEffect(() => {
    const region = chartRef.current;
    if (isLoading || !region) return;
    const observer = new ResizeObserver(() => syncViewport(region));
    observer.observe(region);
    return () => observer.disconnect();
  }, [chartRef, isLoading]);
  useEffect(() => {
    const element = inputRow.current;
    if (!inlineCreate || !element) return;
    const observer = new ResizeObserver(() =>
      setInlineHeight(Math.ceil(element.offsetHeight)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inlineCreate]);
  const unscheduledTrigger = useRef<HTMLButtonElement>(null);
  const [recent, setRecent] = useState<{
    task: TaskRead;
    scope: string;
    focusRow: boolean;
  }>();
  const [unscheduledLimits, setUnscheduledLimits] = useState<
    Record<string, number>
  >({});
  const revealed = recent?.scope === visibilityScope ? recent : undefined;
  useEffect(() => {
    if (!revealed || isLoading || !layoutReady) return;
    const frame = requestAnimationFrame(() => {
      const row = chartRef.current?.querySelector<HTMLElement>(
        `[data-gantt-task-id="${revealed.task.id}"]`,
      );
      row?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (revealed.focusRow) {
        Array.from(
          row?.querySelectorAll<HTMLButtonElement>("[data-gantt-task-title]") ??
            [],
        )
          .find((button) => button.getClientRects().length)
          ?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [chartRef, revealed, isLoading, layoutReady]);
  const revealTask = (task: TaskRead, focusRow = false) => {
    const groupKey = rootPhaseKey(task);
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
  const rootPhaseKeys = useMemo(() => {
    const rootPhaseKeys = new Map<number, string>();
    for (const row of hierarchy) {
      const traversed: TaskRead[] = [];
      const seen = new Set<number>();
      let task = row;
      while (
        task.parent_task_id &&
        !seen.has(task.id) &&
        !rootPhaseKeys.has(task.id)
      ) {
        const parent = hierarchyById.get(task.parent_task_id);
        if (!parent) break;
        seen.add(task.id);
        traversed.push(task);
        task = parent;
      }
      const result = rootPhaseKeys.get(task.id) ?? getPlanningPhaseKey(task);
      rootPhaseKeys.set(task.id, result);
      traversed.forEach(({ id }) => rootPhaseKeys.set(id, result));
    }
    return rootPhaseKeys;
  }, [hierarchy, hierarchyById]);
  const rootPhaseKey = useCallback(
    (task: TaskRead) => rootPhaseKeys.get(task.id) ?? getPlanningPhaseKey(task),
    [rootPhaseKeys],
  );
  const target =
    focusTaskId && active ? hierarchyById.get(focusTaskId) : undefined;
  const targetGroup = target ? rootPhaseKey(target) : undefined;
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
        lastFocusedTask.current = focusTaskId;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    chartRef,
    focusTaskId,
    isLoading,
    layoutReady,
    openGroupForTarget,
    openTasksForTarget,
    setClosedGroups,
    setClosedTasks,
    targetGroup,
  ]);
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
  const dependencies = gantt?.dependencies ?? EMPTY_DEPENDENCIES;
  const taskIdsWithDependencies = useMemo(
    () =>
      new Set(
        dependencies.flatMap((edge) => [
          edge.predecessor_task_id,
          edge.successor_task_id,
        ]),
      ),
    [dependencies],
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
  const milestones = gantt?.milestones ?? EMPTY_MILESTONES;
  const datedTasks = useMemo(
    () =>
      (rangeTasks?.map(withDraft) ?? tasks).filter(
        (task) => !isUnscheduledTask(task),
      ),
    [rangeTasks, tasks, withDraft],
  );
  const unscheduledTasks = useMemo(
    () => tasks.filter(isUnscheduledTask),
    [tasks],
  );
  const unscheduledByPhase = useMemo(() => {
    const result = new Map<string, TaskRead[]>();
    for (const task of unscheduledTasks) {
      const key = rootPhaseKey(task);
      const items = result.get(key);
      if (items) items.push(task);
      else result.set(key, [task]);
    }
    return result;
  }, [unscheduledTasks, rootPhaseKey]);
  const panelTasks = unscheduledGroup
    ? (unscheduledByPhase.get(unscheduledGroup) ?? EMPTY_TASKS)
    : EMPTY_TASKS;
  const range = useMemo(
    () =>
      dragRange ??
      getGanttDisplayRange(
        getDateRange(datedTasks, milestones),
        displayStart,
        displayEnd,
        getTodayGanttRange(displayUnit),
      ),
    [dragRange, datedTasks, milestones, displayStart, displayEnd, displayUnit],
  );
  const eventsQuery = useListEventsProjectsProjectIdGanttEventsGet(
    projectId,
    {
      start: toCalendarDateInput(range.start),
      end: toCalendarDateInput(range.end),
    },
    { query: { enabled: internal && !isLoading, retry: false } },
  );
  const events = eventsQuery.data ?? [];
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
  const visibleMilestones = milestones.filter((milestone) => {
    const date = new Date(milestone.target_date);
    return date >= range.start && date <= range.end;
  });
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
  const startInlineCreate = (target: InlineGanttCreateTarget) => {
    createDirty.current = false;
    setInlineCreate(target);
    setSwitchCreate(undefined);
    const anchor = hierarchyById.get(target.anchorId);
    if (!anchor) return;
    const group = rootPhaseKey(anchor);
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
      chartRef.current
        ?.querySelector<HTMLInputElement>("[data-gantt-create-row] input")
        ?.focus();
      return;
    }
    if (inlineCreate && createDirty.current) setSwitchCreate(target);
    else startInlineCreate(target);
  };
  const visibleById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const selectedAnchorId =
    inlineCreate?.anchorId ?? recentTask?.id ?? focusTaskId;
  const { groups, logicalRows, gridRows } = useMemo(
    () =>
      buildGanttRows({
        tasks,
        phases,
        collapsed,
        collapsedGroups,
        unscheduledLimits,
        rootPhaseKey,
        selectedAnchorId,
        inlineCreate: canCreate ? inlineCreate : undefined,
      }),
    [
      canCreate,
      collapsed,
      collapsedGroups,
      inlineCreate,
      phases,
      rootPhaseKey,
      selectedAnchorId,
      tasks,
      unscheduledLimits,
    ],
  );
  const compact = mountedLayouts.active === "compact";
  const { positioned, totalHeight, taskPositions } = useMemo(() => {
    const { positioned, totalHeight } = positionGanttRows(
      logicalRows,
      (row) => {
        if (row.kind === "create") return inlineHeight;
        if (row.kind === "task") return compact ? 66 : 33;
        return row.kind === "group" ? 28 : 34;
      },
    );
    const taskPositions = new Map(
      positioned.flatMap((entry) =>
        entry.row.kind === "task" ? [[entry.row.task.id, entry] as const] : [],
      ),
    );
    return { positioned, totalHeight, taskPositions };
  }, [logicalRows, compact, inlineHeight]);
  const retained = new Set<number>();
  for (const id of [focusedRow, draggedRow, focusTaskId, recentTask?.id]) {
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
  const renderedRows = windowGanttRows(
    positioned,
    viewport.top,
    viewport.height,
    retained,
  );
  const revealGridRow = (id: number) => {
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
  };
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
    Math.max(392, Math.min(Math.round(viewport.width * 0.72), width));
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
    return task ? [task] : [];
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
                planning.rows[id] ? undefined : visibleById.get(id),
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
  ): GanttOrderControl | undefined => {
    if (ids.length < 2) return;
    const index = ids.indexOf(id);
    return {
      id,
      group,
      label,
      previous: ids[index - 1],
      next: ids[index + 1],
      disabled: order.isPending || Boolean(dragRange),
      save: (move, name, trigger) =>
        order.mutate({ kind, move, label: name, trigger }),
    };
  };
  const phaseLabels = getPlanningPhaseLabels(phases);
  const timelineWidth = getTimelineWidth(range, displayUnit);
  const ganttGridStyle = {
    gridTemplateColumns: `var(--gantt-task-width) minmax(${timelineWidth}px, 1fr)`,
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

  const renderTaskRow = (
    task: TaskRead,
    siblings: number[],
    rowIndex: number,
  ) => {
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
    const parentId = task.parent_task_id ?? null;
    const taskPhaseKey = getPlanningPhaseKey(task);
    const siblingKey = `${taskPhaseKey}:${parentId ?? "root"}`;
    const orderControl =
      canUpdate && canReorder
        ? getOrderControl(
            "task",
            `task:${siblingKey}`,
            task.id,
            task.title,
            siblings,
          )
        : undefined;
    return (
      <div
        key={task.id}
        data-gantt-task-id={task.id}
        data-gantt-order-group={orderControl?.group}
        data-gantt-order-id={orderControl?.id}
        className={cn("h-full", GANTT_ORDER_ROW)}
      >
        <GanttTaskRow
          phases={phases}
          rowIndex={rowIndex}
          task={task}
          detailHref={withReturn(taskPath)}
          hierarchyPath={hierarchyPath.reverse().join(" / ")}
          mountedLayouts={mountedLayouts}
          warnings={dependencyWarnings.get(task.id) ?? []}
          range={range}
          summary={summaries.get(task.id)}
          showParentOwn={showParentOwn}
          showActual={showActual}
          effortUnit={effortUnit}
          selected={selection.checked.has(task.id)}
          hasOverdueAssumption={affectedIds.has(task.id)}
          selectionControl={
            canUpdate ? (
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
                  selection.toggle(task.id, event.target.checked, extend);
                  statusSelection.current = undefined;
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
              className="flex min-h-8 min-w-0 items-center border-r border-border/60 px-0.5 outline-none last:border-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[grid-selected=true]:bg-primary/10"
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
          assigneeLabel={assigneeId ? getTaskUserLabel(assigneeId) : "担当なし"}
          assigneeAvatarUrl={
            assigneeId ? usersById.get(assigneeId)?.avatar_url : undefined
          }
          orderControl={orderControl}
          addChild={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-6 shrink-0 opacity-0 group-hover/gantt-row:opacity-100 group-focus-within/gantt-row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
                  aria-label={`${task.title}の行メニュー`}
                  onPointerDown={(event) => {
                    createTrigger.current = event.currentTarget;
                  }}
                  onKeyDown={(event) => {
                    createTrigger.current = event.currentTarget;
                  }}
                >
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={withReturn(taskPath)} prefetch={false}>
                    タスク詳細を開く
                  </Link>
                </DropdownMenuItem>
                {taskIdsWithDependencies.has(task.id) && (
                  <DropdownMenuItem asChild>
                    <Link
                      href={withReturn(`${taskPath}#task-dependencies`)}
                      prefetch={false}
                    >
                      {!showParentOwn && parentTaskIds.has(task.id)
                        ? "親の自己予定と依存関係を確認"
                        : "依存関係を確認"}
                    </Link>
                  </DropdownMenuItem>
                )}
                {canUpdate && (
                  <DropdownMenuItem
                    onSelect={() => {
                      const trigger = createTrigger.current;
                      if (trigger) openTaskDetail(task.id, trigger);
                    }}
                  >
                    タスク名・基本情報を編集
                  </DropdownMenuItem>
                )}
                {canUpdate && (
                  <DropdownMenuItem
                    onSelect={() => {
                      const trigger = createTrigger.current;
                      if (trigger) planning.openEditor(task, trigger);
                    }}
                  >
                    自己予定を編集
                  </DropdownMenuItem>
                )}
                {canCreate && !task.phase_archived && (
                  <>
                    <DropdownMenuItem
                      onSelect={() => openInlineCreate(task, false)}
                    >
                      子タスクを追加
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => openInlineCreate(task, true)}
                    >
                      同階層に追加
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          }
          highlightedDropDate={highlightedDropDate}
          unscheduledTasks={unscheduledTasks}
          hasChildren={parentTaskIds.has(task.id)}
          isCollapsed={collapsed.has(task.id)}
          canUpdate={
            canUpdate &&
            !planning.pendingDraft &&
            !batch.isPending &&
            !batch.unknown &&
            !["unknown", "conflict"].includes(
              planning.rows[task.id]?.status ?? "",
            )
          }
          planning={planning}
          canEditPlanning={canUpdate}
          onToggleCollapse={() =>
            setClosedTasks(
              (collapsed.has(task.id)
                ? [...collapsed].filter((id) => id !== task.id)
                : [...collapsed, task.id]
              ).join(","),
            )
          }
          onDragActive={(active) => {
            setDragRange(active ? range : null);
            setDraggedRow(active ? task.id : undefined);
          }}
          onOpenDetail={openTaskDetail}
          onDropUnscheduledTask={(task, dropDate) =>
            dropUnscheduledTask(task, dropDate)
          }
          onDropDateHover={setHighlightedDropDate}
          onDropDateClear={() => setHighlightedDropDate(null)}
        />
      </div>
    );
  };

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
  const gridViewport = tableGrid.viewport;
  return (
    <div className="@container flex flex-col gap-1">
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
          (unscheduledTrigger.current?.isConnected
            ? unscheduledTrigger.current
            : chartRef.current
          )?.focus();
        }}
        onOpenDetail={openTaskDetail}
        onDragStart={setDraggingUnscheduledTaskId}
        onDragEnd={clearUnscheduledDragState}
        onAddToday={(task) =>
          dropUnscheduledTask(task, toCalendarDate(new Date()))
        }
      />
      <div
        className="flex min-w-0 items-center gap-1.5"
        aria-label="ガントの操作"
      >
        {controls}
        <div className="hidden items-center gap-1.5 lg:flex">
          <GridColumnSettings
            {...columns}
            onWidth={(id, width) =>
              columns.onWidth(id, id === "task" ? Math.max(180, width) : width)
            }
          />
          <select
            className="h-8 rounded-md border bg-background px-2 text-xs"
            aria-label="親タスクの表示"
            value={showParentOwn ? "own" : "aggregate"}
            onChange={(event) => setShowParentOwn(event.target.value === "own")}
          >
            <option value="aggregate">親の集約期間</option>
            <option value="own">親の自己予定</option>
          </select>
        </div>
        {canUpdate && (
          <div className="hidden xl:flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!planning.canUndo || batch.isPending || batch.unknown}
              onClick={planning.undo}
            >
              元に戻す
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!planning.canRedo || batch.isPending || batch.unknown}
              onClick={planning.redo}
            >
              やり直す
            </Button>
          </div>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label="ガントの表示と操作"
            >
              <EllipsisIcon />
              <span className="hidden xl:inline">表示・操作</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            aria-label="ガントの表示と操作"
            className="max-h-[min(75dvh,34rem)] w-[min(26rem,calc(100vw-1.5rem))] flex-row flex-wrap items-center overflow-y-auto"
          >
            <div className="flex items-center gap-1.5 lg:hidden">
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
            {canUpdate && (
              <div className="flex gap-1 xl:hidden">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    !planning.canUndo || batch.isPending || batch.unknown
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
                    !planning.canRedo || batch.isPending || batch.unknown
                  }
                  onClick={planning.redo}
                >
                  やり直す
                </Button>
              </div>
            )}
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
                  batch.unknown ||
                  batch.isPending,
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
                chartRef.current?.scrollTo({ left: 0 });
                chartRef.current?.focus({ preventScroll: true });
              }}
            >
              期間の先頭へ
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="sr-only focus:not-sr-only sm:not-sr-only"
              onClick={() => chartRef.current?.focus()}
            >
              日程表にフォーカス
            </Button>
          </PopoverContent>
        </Popover>
      </div>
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
      <div
        {...gridViewport}
        role="region"
        data-gantt-scroll=""
        onScroll={(event) => syncViewport(event.currentTarget)}
        onFocusCapture={(event) => {
          const row = (event.target as HTMLElement).closest<HTMLElement>(
            "[data-gantt-task-id]",
          );
          if (row) setFocusedRow(Number(row.dataset.ganttTaskId));
          const group = (event.target as HTMLElement).closest<HTMLElement>(
            "[data-gantt-group-key]",
          );
          setFocusedGroup(group?.dataset.ganttGroupKey);
        }}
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
              left: event.key === "Home" ? 0 : event.currentTarget.scrollWidth,
            });
          }
        }}
        className="max-h-[min(75dvh,60rem)] overflow-auto rounded-md border data-[gantt-reordering]:cursor-grabbing [--gantt-task-width:min(16rem,68cqi)] @min-[50rem]:[--gantt-task-width:min(var(--gantt-column-width),72cqi)] focus-visible:outline-2 focus-visible:outline-ring"
        style={
          {
            "--gantt-columns": columns.visible
              .map((column) => {
                if (column === "selection") return "32px";
                if (column === "wbs") return "58px";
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
            className="sticky top-0 z-30 grid border-b bg-muted text-xs font-medium text-muted-foreground"
            style={ganttGridStyle}
          >
            <div
              ref={desktopHeader}
              className={cn(
                "sticky left-0 z-10 hidden grid-rows-[1fr_auto] items-end border-r bg-muted @min-[50rem]:grid",
                GANTT_COLUMNS,
              )}
            >
              <div className="col-span-full flex min-w-0 flex-wrap items-center gap-x-3 px-2 py-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block w-4",
                      showParentOwn
                        ? "h-1.5 rounded-sm bg-muted-foreground"
                        : "h-2 border-x border-t border-muted-foreground",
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
                <span className="text-destructive">│ 今日</span>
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
                    className="truncate border-r border-border/60 px-1.5 py-1 last:border-r-0"
                  >
                    {column.id === "selection" && canUpdate && (
                      <input
                        type="checkbox"
                        className="mr-2 size-3 accent-primary"
                        aria-label="表示中のタスクをすべて選択"
                        checked={selection.hasAll}
                        onChange={(event) => {
                          selection.selectAll(event.target.checked);
                          statusSelection.current = undefined;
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
                    ) : ["estimate", "planned", "actual", "remaining"].includes(
                        column.id,
                      ) ? (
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
              {renderedRows.map(({ row, index, top, height }) => {
                const rowStyle = {
                  top,
                  height: row.kind === "create" ? undefined : height,
                };
                let content: React.ReactNode;
                if (row.kind === "task") {
                  content = renderTaskRow(row.task, row.siblings, index + 2);
                } else if (row.kind === "create") {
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
                          onClick={() =>
                            setUnscheduledLimits((previous) => ({
                              ...previous,
                              [group.key]: limit + UNSCHEDULED_ROW_BATCH,
                            }))
                          }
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
                          className="sticky left-0 z-10 flex h-[27px] min-w-0 items-center gap-0.5 border-r bg-muted px-2"
                        >
                          {orderControl && (
                            <GanttOrderHandle {...orderControl} />
                          )}
                          <h3 className="min-w-0 break-words text-sm font-medium">
                            <button
                              type="button"
                              aria-expanded={expanded}
                              className="flex min-w-0 items-center gap-1 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring"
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
                                <ChevronDownIcon className="size-4" />
                              ) : (
                                <ChevronRightIcon className="size-4" />
                              )}
                              {phaseTone && (
                                <span
                                  aria-hidden="true"
                                  className={`size-2 shrink-0 rounded-full ${phaseTone}`}
                                />
                              )}
                              {group.label}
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
                                unscheduledTrigger.current =
                                  event.currentTarget;
                                onUnscheduledGroupChange(group.key);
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
              })}
            </div>
          </div>
        </div>
      </div>
      {calendarTarget && (
        <CalendarEventDialog
          projectId={projectId}
          target={calendarTarget}
          onClose={() => setCalendarTarget(undefined)}
        />
      )}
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
      <TaskDetailSheet
        listPath={planningPath}
        planningActions={(task, editable) =>
          editable && !planning.rows[task.id] ? (
            <div className="flex flex-col items-start gap-1">
              <TaskEditableSection
                key={task.id}
                task={task}
                section="title"
                label="タスク名を編集"
                canUpdate
                presentation="popover"
              >
                タスク名を編集
              </TaskEditableSection>
              <GanttParentEditor
                task={task}
                descendants={descendantsOf(task.id)}
              />
            </div>
          ) : null
        }
        onEstimate={
          onEstimate &&
          ((task) => {
            setSelectedTaskId(null);
            setEstimateRow(task);
          })
        }
        projectId={projectId}
        taskId={selectedTaskId}
        triggerRef={detailTrigger}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTaskId(null);
          }
        }}
      />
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
    </div>
  );
}
