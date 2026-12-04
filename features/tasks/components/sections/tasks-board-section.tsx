"use client";

import { useMemo, useRef, useState } from "react";

import type { TaskRead } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import { PlusIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  mutationFailure,
  type MutationState,
} from "@/components/shared/forms/mutation-feedback";
import { invalidateTaskProjectSurfaces } from "../../lib/task-cache";
import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { useTaskBoardColumns } from "../../hooks/use-task-board-columns";

import { TASK_STATUS_OPTIONS } from "../../constants/task-options";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { useProjectBoards } from "../../hooks/use-project-boards";
import {
  useUpdateTaskStatus,
  type TaskBoardPlacement,
} from "../../hooks/use-update-task-status";
import {
  type BoardSwimlane,
  getBoardStatusClassName,
  getNextTaskBoardSortOrder,
  getTaskBoardSwimlanes,
} from "../../lib/task-board";
import { TaskAssignee } from "../shared/task-assignee";
import { TaskBoardCard } from "../board/task-board-card";
import type { TaskBoardDisplayFields } from "../board/task-board-display-settings";
import { TaskDetailSheet } from "./task-detail-sheet";
export type { BoardSwimlane } from "../../lib/task-board";

type TasksBoardSectionProps = {
  projectId: number;
  tasks: TaskRead[];
  columns: ReturnType<typeof useTaskBoardColumns>["columns"];
  displayFields: TaskBoardDisplayFields;
  canUpdate: boolean;
  canAppendToColumn: boolean;
  canPlaceCards: boolean;
  swimlane: BoardSwimlane;
  isCompletedCollapsed: boolean;
  onBrowseChildren: (taskId: number) => void;
  onQuickCreate?: (status: string, trigger: HTMLElement) => void;
};

export function TasksBoardSection({
  projectId,
  tasks,
  columns,
  displayFields,
  canUpdate,
  canAppendToColumn,
  canPlaceCards,
  swimlane,
  isCompletedCollapsed,
  onBrowseChildren,
  onQuickCreate,
}: TasksBoardSectionProps) {
  const queryClient = useQueryClient();
  const [moving, setMoving] = useState<number>();
  const [moveResults, setMoveResults] = useState<Record<number, MutationState>>(
    {},
  );
  const movingTask = useRef<number | undefined>(undefined);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const { updateTaskStatus, isPending, returnDialog } =
    useUpdateTaskStatus(projectId);
  const { getTaskUserLabel, usersById } = useTaskUserMap(projectId);
  const { defaultBoard } = useProjectBoards(projectId);
  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const visibleStatuses = TASK_STATUS_OPTIONS.filter(
    (status) =>
      !isCompletedCollapsed ||
      (status.value !== "done" && status.value !== "cancelled"),
  );
  const swimlanes = useMemo(() => {
    const lanes = getTaskBoardSwimlanes(
      tasks,
      swimlane,
      getTaskUserLabel,
      tasksById,
    );
    return lanes.length ? lanes : [{ key: "all", label: "すべて", tasks: [] }];
  }, [getTaskUserLabel, swimlane, tasks, tasksById]);

  const moveTask = async (
    task: TaskRead,
    status: string,
    restoreFocus = false,
    placement?: TaskBoardPlacement,
  ) => {
    if (
      !canUpdate ||
      movingTask.current !== undefined ||
      (!placement && task.status === status) ||
      moveResults[task.id] === "unknown" ||
      moveResults[task.id] === "conflict"
    )
      return;
    movingTask.current = task.id;
    setMoving(task.id);

    try {
      const destination = columns.find((entry) => entry.value === status);
      // A partially loaded column can be a valid status destination, but it has no
      // authoritative last rank on the client. Keep the existing status-only path.
      const rankKnown =
        canAppendToColumn &&
        destination?.total !== undefined &&
        destination.total === destination.tasks.length &&
        !destination.stalePages &&
        !destination.error;
      const saved = await updateTaskStatus(
        task,
        status,
        placement
          ? { placement }
          : rankKnown
            ? {
                boardId: defaultBoard?.id,
                sortOrder: getNextTaskBoardSortOrder(tasks, status),
              }
            : {},
      );
      if (saved.status === status) {
        setMoveResults((current) => ({ ...current, [task.id]: "success" }));
        setTimeout(
          () =>
            setMoveResults((current) =>
              current[task.id] === "success"
                ? { ...current, [task.id]: "idle" }
                : current,
            ),
          1600,
        );
      }
    } catch (error) {
      setMoveResults((current) => ({
        ...current,
        [task.id]: mutationFailure(error),
      }));
    } finally {
      movingTask.current = undefined;
      setMoving(undefined);
      if (restoreFocus) {
        requestAnimationFrame(() => {
          const board = boardRef.current;
          if (!board || document.activeElement !== document.body) return;

          // 状態が変わるとカードは別の列に再マウントされる。
          const trigger = board.querySelector<HTMLButtonElement>(
            `[data-board-task-id="${task.id}"]`,
          );
          (trigger ?? board).focus();
        });
      }
    }
  };
  const handleDrop = (
    event: React.DragEvent<HTMLDivElement>,
    status: string,
  ) => {
    event.preventDefault();

    if (!canUpdate || isPending) {
      return;
    }

    const task = tasksById.get(
      Number(event.dataTransfer.getData("text/plain")),
    );

    if (!task) return;
    let placement: TaskBoardPlacement | undefined;
    if (canPlaceCards && swimlane === "none") {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-board-rank-id]")
          : null;
      if (target) {
        const anchorTaskId = Number(target.dataset.boardRankId);
        if (task.id === anchorTaskId) return;
        const bounds = target.getBoundingClientRect();
        placement = {
          anchorTaskId,
          afterAnchor: event.clientY > bounds.top + bounds.height / 2,
        };
      } else if (canAppendToColumn) {
        placement = {};
      }
    }
    void moveTask(task, status, false, placement).catch(() => undefined);
  };

  return (
    <div
      ref={boardRef}
      role="region"
      aria-label="タスクボード"
      tabIndex={-1}
      className="flex flex-col gap-3"
    >
      {returnDialog}
      <div className="flex flex-col gap-5">
        {swimlanes.map((lane) => (
          <section key={lane.key} className="flex flex-col gap-2">
            {swimlane !== "none" ? (
              <div className="flex items-center justify-between gap-3">
                <h3 className="min-w-0 break-words text-sm font-semibold">
                  {lane.label}
                </h3>
                <span className="text-xs text-muted-foreground">
                  表示 {lane.tasks.length}件
                </span>
              </div>
            ) : null}
            <div className="overflow-x-auto pb-2">
              <div className="grid auto-cols-[minmax(280px,320px)] grid-flow-col gap-3">
                {visibleStatuses.map((status) => {
                  const page = columns.find(
                    (column) => column.value === status.value,
                  );
                  const columnTasks = lane.tasks.filter(
                    (task) => task.status === status.value,
                  );

                  return (
                    <div
                      key={`${lane.key}-${status.value}`}
                      className={cn(
                        "flex h-[clamp(30rem,calc(100vh-14rem),52rem)] min-w-0 flex-col overflow-hidden rounded-lg border",
                        "bg-muted/30",
                      )}
                    >
                      <div className="flex items-center justify-between border-b border-current/20 px-3 py-2">
                        <h4
                          className={cn(
                            "rounded px-1.5 py-0.5 text-sm font-semibold",
                            getBoardStatusClassName(status.value),
                          )}
                        >
                          {status.label}
                        </h4>
                        <span className="rounded-full border border-current/20 bg-background/70 px-2 py-0.5 text-xs font-medium text-foreground">
                          {page?.total === undefined
                            ? "…"
                            : swimlane === "none"
                              ? page.total
                              : columnTasks.length}
                        </span>
                        {onQuickCreate &&
                          swimlane === "none" &&
                          !["returned", "done", "cancelled"].includes(
                            status.value,
                          ) && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`${status.label}にタスクを追加`}
                              onClick={(event) =>
                                onQuickCreate(status.value, event.currentTarget)
                              }
                            >
                              <PlusIcon />
                            </Button>
                          )}
                      </div>
                      <div
                        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
                        onDragOver={(event) => {
                          if (canUpdate && !isPending) {
                            event.preventDefault();
                          }
                        }}
                        onDrop={(event) => handleDrop(event, status.value)}
                      >
                        {columnTasks.length ? (
                          columnTasks.map((task, index) => (
                            <TaskBoardCard
                              key={task.id}
                              projectId={projectId}
                              task={task}
                              childCount={page?.childCounts[task.id]}
                              displayFields={displayFields}
                              canUpdate={canUpdate}
                              isPending={isPending || moving !== undefined}
                              feedback={
                                isPending && moving === task.id
                                  ? "pending"
                                  : moveResults[task.id]
                              }
                              onReconcile={async () => {
                                await invalidateTaskProjectSurfaces(
                                  queryClient,
                                  projectId,
                                );
                                if (
                                  window.confirm(
                                    "カードの現在の状態を確認しましたか？",
                                  )
                                )
                                  setMoveResults((current) => ({
                                    ...current,
                                    [task.id]: "idle",
                                  }));
                              }}
                              moveStatuses={TASK_STATUS_OPTIONS}
                              assignee={
                                <TaskAssignee
                                  userId={task.assignee_id}
                                  user={
                                    task.assignee_id == null
                                      ? undefined
                                      : usersById.get(task.assignee_id)
                                  }
                                />
                              }
                              onMove={(targetStatus) =>
                                moveTask(task, targetStatus, true)
                              }
                              reorder={
                                canPlaceCards && swimlane === "none"
                                  ? [
                                      {
                                        anchor: columnTasks[index - 1],
                                        label: "1つ上へ",
                                        afterAnchor: false,
                                      },
                                      {
                                        anchor: columnTasks[index + 1],
                                        label: "1つ下へ",
                                        afterAnchor: true,
                                      },
                                    ].flatMap(
                                      ({ anchor, label, afterAnchor }) =>
                                        anchor
                                          ? [
                                              {
                                                label,
                                                move: () =>
                                                  moveTask(
                                                    task,
                                                    status.value,
                                                    true,
                                                    {
                                                      anchorTaskId: anchor.id,
                                                      afterAnchor,
                                                    },
                                                  ),
                                              },
                                            ]
                                          : [],
                                    )
                                  : []
                              }
                              onOpenDetail={(taskId, trigger) => {
                                detailTrigger.current = trigger;
                                setSelectedTaskId(taskId);
                              }}
                              onBrowseChildren={onBrowseChildren}
                            />
                          ))
                        ) : page?.pending || page?.error ? null : (
                          <div className="rounded-lg border border-dashed border-current/25 bg-background/60 p-3 text-xs text-foreground">
                            タスクはありません。
                          </div>
                        )}
                        {page?.error && (
                          <DataLoadError
                            resourceName={`${status.label}のカード`}
                            onRetry={page.retry}
                          />
                        )}
                        {page?.pending && (
                          <p
                            role="status"
                            className="p-2 text-xs text-muted-foreground"
                          >
                            読み込み中…
                          </p>
                        )}
                        {page?.stalePages ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={page.pending}
                            onClick={page.reset}
                          >
                            列を再取得
                          </Button>
                        ) : (
                          page?.hasMore &&
                          !page.error && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={page.pending}
                              onClick={page.next}
                            >
                              さらに表示（{page.tasks.length} / {page.total}件）
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ))}
      </div>
      <TaskDetailSheet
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
    </div>
  );
}
