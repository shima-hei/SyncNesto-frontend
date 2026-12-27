import { type TasksGanttSectionProps } from "./gantt-section-props";
import {
  type useGanttTasks,
  type useGanttReveal,
  EMPTY_TASKS,
} from "./gantt-hierarchy";

import { type useGanttInspector } from "./gantt-detail";
import { type useGanttViewport } from "./gantt-window";
import { createDragSignal } from "./gantt-drag-layer";

import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import type { TaskRead } from "@/lib/api/generated/model";
import { toCalendarDate, toCalendarDateInput } from "@/lib/format/date";
import {
  getPlanningPhaseKey,
  getPlanningPhaseLabels,
  isUnscheduledTask,
} from "../../../lib/planning-phases";
import { type InlineGanttCreateTarget } from "../../../lib/gantt-rows";
import { GanttQuickTask } from "../../gantt/gantt-quick-task";
import { UnscheduledTasksPanel } from "../../gantt/unscheduled-tasks-panel";

const UNSCHEDULED_ROW_BATCH = 20;

export function useGanttCreation(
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
    closeInlineCreate,
    onCreateDraftChange,
    moreUnscheduled,
    unscheduledByPhase,
    showUnscheduled,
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
  } as const;
}
