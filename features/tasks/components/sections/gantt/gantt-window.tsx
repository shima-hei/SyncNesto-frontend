import { type TasksGanttSectionProps } from "./gantt-section-props";
import {
  type useGanttTasks,
  type useGanttReveal,
  type useGanttRows,
} from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttCreation } from "./gantt-creation";

import { type useGanttOrdering } from "./gantt-ordering";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  memo,
  useSyncExternalStore,
} from "react";
import { useScrollRegionPosition } from "@/hooks/use-scroll-region-position";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { getPlanningPhaseKey } from "../../../lib/planning-phases";
import {
  buildGanttRows,
  type InlineGanttCreateTarget,
} from "../../../lib/gantt-rows";
import {
  type DateRange,
  getTodayScrollLeft,
  getInclusiveDays,
  getTimelineWidth,
} from "../../../lib/gantt-timeline";
import {
  createGanttScrollStore,
  ganttRowHeight,
} from "../../../lib/gantt-viewport";
import {
  type GanttPositionedRow,
  positionGanttRows,
  windowGanttRows,
} from "../../../lib/gantt-row-window";

export type ChartOrigin = {
  scope: string;
  top: number;
  left: number;
  trigger?: HTMLElement | null;
};

export type WindowEntry = GanttPositionedRow<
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

export function GanttWindow({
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

export function useGanttViewport(props: TasksGanttSectionProps) {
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
  const handleChartKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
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
  };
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
    gridHeader,
    desktopHeader,
    inputRow,
    syncViewport,
    captureFocus,
    handleChartKey,
    rowBody,
    scroll,
  } as const;
}

// 期間を指定せずに開いたとき、または「今日」を押したときは今日から見せる。
export function useGanttToday(
  props: TasksGanttSectionProps,
  range: DateRange,
  view: ReturnType<typeof useGanttViewport>,
) {
  const {
    displayStart,
    displayUnit,
    focusTaskId,
    isLoading,
    onTodayShown,
    todayStart,
  } = props;
  const { chartRef, layoutReady } = view;
  const openedUnit = useRef<string>(undefined);
  useEffect(() => {
    const chart = chartRef.current;
    if (isLoading || !layoutReady || !chart) return;
    const requested = Boolean(todayStart) && todayStart === displayStart;
    // 前回の横位置が復元済みなら、開いただけでは動かさない。
    const opened =
      !displayStart &&
      !focusTaskId &&
      openedUnit.current !== displayUnit &&
      chart.scrollLeft === 0;
    openedUnit.current = displayUnit;
    if (!requested && !opened) return;
    chart.scrollTo({ left: getTodayScrollLeft(range, displayUnit) });
    if (requested) onTodayShown?.();
  }, [
    chartRef,
    displayStart,
    displayUnit,
    focusTaskId,
    isLoading,
    layoutReady,
    onTodayShown,
    range,
    todayStart,
  ]);
}

export function useGanttTargetFocus(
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

export function useGanttRowNavigation(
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

export function getGanttRetention(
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

  return retained;
}
