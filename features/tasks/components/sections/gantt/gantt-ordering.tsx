import { type TasksGanttSectionProps } from "./gantt-section-props";
import {
  type useGanttRows,
  type useGanttReveal,
  type useGanttTasks,
} from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttCreation } from "./gantt-creation";
import { type useGanttInspector } from "./gantt-detail";

import { createDragSignal, DragLayer } from "./gantt-drag-layer";

import { type useGanttEditing } from "./gantt-grid-editing";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { TaskRead } from "@/lib/api/generated/model";
import { getPlanningPhaseKey } from "../../../lib/planning-phases";
import { useGanttOrder } from "../../../hooks/use-gantt-order";
import { type GanttOrderControl } from "../../gantt/gantt-order-handle";

export function useGanttOrdering(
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
    phaseByKey,
    getOrderControl,
    displayedPhaseIds,
    taskOrder,
    dragTask,
    orderDialog,
    orderFeedback,
  } as const;
}
