"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

import type { TaskRead } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import { PlusIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  mutationFailure,
  MutationFeedback,
} from "@/components/shared/forms/mutation-feedback";
import { ApiError } from "@/lib/api/error";
import { readTaskTasksTaskIdGet as readTask } from "@/lib/api/generated/tasks/tasks";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  invalidateTaskProjectSurfaces,
  setTaskDetailCache,
} from "../../lib/task-cache";
import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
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
import {
  projectBoardMoves,
  readPendingBoardMoves,
  storePendingBoardMoves,
  type BoardMove,
} from "../../lib/task-board-mutation";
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
  const { user } = useAuth();
  const [moves, setMoves] = useState<Record<number, BoardMove>>({});
  const [storageReady, setStorageReady] = useState<string>();
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const movingTasks = useRef(new Set<number>());
  const moveOrder = useRef(0);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const detailGuard = useInspectorFormGuard();
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const { updateTaskStatus, isAwaitingReason, returnDialog } =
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
  const sortedMoves = useMemo(
    () => Object.values(moves).sort((left, right) => left.order - right.order),
    [moves],
  );
  const pendingCount = sortedMoves.filter(
    ({ state }) => state === "pending",
  ).length;
  const unfinished = sortedMoves.some(
    ({ state }) => state === "pending" || state === "unknown",
  );
  const storageKey = user
    ? `syncnesto:pending-board-moves:${user.id}:${projectId}`
    : undefined;
  useEffect(() => {
    if (!storageKey) return;
    let disposed = false;
    const pending = readPendingBoardMoves(storageKey);
    moveOrder.current = Math.max(
      moveOrder.current,
      ...pending.map(({ order }) => order),
    );
    void Promise.allSettled(
      pending.map(async (move): Promise<BoardMove> => ({
        ...move,
        task: { ...(await readTask(move.task.id)), ...move.task },
        state: "unknown",
      })),
    ).then((results) => {
      if (disposed) return;
      setMoves((current) => ({
        ...Object.fromEntries(
          results.flatMap((result) =>
            result.status === "fulfilled" &&
            result.value.task.project_id === projectId
              ? [[result.value.task.id, result.value]]
              : [],
          ),
        ),
        ...current,
      }));
      const failed = results.some(({ status }) => status === "rejected");
      setRestoreFailed(failed);
      setStorageReady(failed ? undefined : storageKey);
    });
    return () => {
      disposed = true;
    };
  }, [projectId, storageKey, restoreAttempt]);
  useEffect(() => {
    if (storageKey && storageReady === storageKey) {
      storePendingBoardMoves(storageKey, sortedMoves);
    }
  }, [sortedMoves, storageKey, storageReady]);
  useEffect(() => {
    if (!unfinished) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unfinished]);
  const activeMove = sortedMoves.at(-1);
  const { displayed, counts } = projectBoardMoves(
    tasks,
    sortedMoves,
    new Set(
      visibleStatuses
        .filter(({ value }) => columns.some((column) => column.value === value))
        .map(({ value }) => value),
    ),
  );
  const lanes = getTaskBoardSwimlanes(
    displayed,
    swimlane,
    getTaskUserLabel,
    tasksById,
  );
  const swimlanes = lanes.length
    ? lanes
    : [{ key: "all", label: "すべて", tasks: [] }];

  const updateMove = (id: number, order: number, patch: Partial<BoardMove>) => {
    setMoves((current) =>
      current[id]?.order === order
        ? { ...current, [id]: { ...current[id], ...patch } }
        : current,
    );
  };
  const dismissMove = (id: number, order: number) => {
    setMoves((current) => {
      if (current[id]?.order !== order) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const reconcileMove = async (move: BoardMove) => {
    if (movingTasks.current.has(move.task.id)) return;
    movingTasks.current.add(move.task.id);
    try {
      const latest = await readTask(move.task.id);
      setTaskDetailCache(queryClient, latest.id, latest);
      await invalidateTaskProjectSurfaces(queryClient, projectId);
      const anchor = move.placement?.anchorTaskId
        ? await readTask(move.placement.anchorTaskId)
        : undefined;
      const orderedBefore =
        anchor &&
        ((latest.sort_order ?? 0) < (anchor.sort_order ?? 0) ||
          (latest.sort_order === anchor.sort_order && latest.id < anchor.id));
      const placementMatches =
        !anchor ||
        (anchor.status === latest.status &&
          orderedBefore !== Boolean(move.placement?.afterAnchor));
      const changed =
        move.task.status !== move.destination ||
        latest.sort_order !== move.task.sort_order;
      if (
        latest.version > move.task.version &&
        latest.status === move.destination &&
        changed &&
        placementMatches
      ) {
        updateMove(latest.id, move.order, {
          state: "success",
          saved: latest,
          message: "現在の状態を確認しました",
        });
        setTimeout(() => dismissMove(latest.id, move.order), 2000);
      } else {
        updateMove(latest.id, move.order, {
          state: "error",
          task: latest,
          message: "最新状態を確認しました。移動を再実行できます",
        });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        updateMove(move.task.id, move.order, {
          state: "error",
          forbidden: true,
          message: "このタスクを変更する権限がありません",
        });
      } else {
        updateMove(move.task.id, move.order, {
          message: "最新状態を取得できませんでした",
        });
      }
    } finally {
      movingTasks.current.delete(move.task.id);
    }
  };

  const moveTask = async (
    task: TaskRead,
    status: string,
    restoreFocus = false,
    placement?: TaskBoardPlacement,
  ) => {
    if (
      !canUpdate ||
      movingTasks.current.has(task.id) ||
      (!placement && task.status === status) ||
      moves[task.id]?.state === "unknown" ||
      moves[task.id]?.state === "conflict" ||
      moves[task.id]?.forbidden
    )
      return;
    movingTasks.current.add(task.id);
    const order = ++moveOrder.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const restoreCardFocus = () => {
      const board = boardRef.current;
      if (!board || document.activeElement !== document.body) return;
      const card = board.querySelector<HTMLButtonElement>(
        `[data-board-task-id="${task.id}"]`,
      );
      (card ?? board).focus({ preventScroll: true });
    };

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
      await updateTaskStatus(task, status, {
        placement,
        ...(rankKnown && !placement
          ? {
              boardId: defaultBoard?.id,
              sortOrder: getNextTaskBoardSortOrder(tasks, status),
            }
          : {}),
        onBegin: () => {
          setMoves((current) => ({
            ...current,
            [task.id]: {
              task,
              destination: status,
              order,
              placement,
              state: "pending",
            },
          }));
          if (restoreFocus)
            requestAnimationFrame(() =>
              requestAnimationFrame(restoreCardFocus),
            );
          timer = setTimeout(
            () => updateMove(task.id, order, { overdue: true }),
            2000,
          );
        },
        onCommitted: (saved) => {
          clearTimeout(timer);
          updateMove(task.id, order, { state: "success", saved });
        },
      });
      setTimeout(() => dismissMove(task.id, order), 1700);
    } catch (error) {
      const state = mutationFailure(error);
      const forbidden = error instanceof ApiError && error.status === 403;
      updateMove(task.id, order, {
        state,
        forbidden,
        message: forbidden
          ? "このタスクを変更する権限がありません"
          : state === "error" && error instanceof ApiError
            ? error.message
            : undefined,
      });
    } finally {
      clearTimeout(timer);
      movingTasks.current.delete(task.id);
      if (restoreFocus) requestAnimationFrame(restoreCardFocus);
    }
  };
  const handleDrop = (
    event: React.DragEvent<HTMLDivElement>,
    status: string,
  ) => {
    event.preventDefault();

    if (!canUpdate || isAwaitingReason) {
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

  const openTask = (taskId: number, trigger: HTMLButtonElement | null) => {
    if (taskId !== selectedTaskId && !detailGuard.allowLeave()) return;
    detailTrigger.current = trigger;
    setSelectedTaskId(taskId);
  };
  const board = (
    <div
      ref={boardRef}
      role="region"
      aria-label="タスクボード"
      tabIndex={-1}
      className="flex flex-col gap-3"
    >
      {returnDialog}
      {canUpdate && (
        <div
          className="flex h-8 min-w-0 items-center gap-2 overflow-hidden rounded-md border border-transparent px-2 data-[active=true]:border-border data-[active=true]:bg-muted/50"
          data-active={Boolean(activeMove) || restoreFailed}
          data-board-save-status
        >
          <MutationFeedback
            state={activeMove?.state ?? (restoreFailed ? "unknown" : "idle")}
            label={
              activeMove
                ? [
                    activeMove.task.task_code ?? activeMove.task.title,
                    activeMove.message ??
                      (activeMove.state === "pending"
                        ? activeMove.overdue
                          ? "更新に時間がかかっています"
                          : "を更新中"
                        : activeMove.state === "success"
                          ? "を保存しました"
                          : activeMove.state === "unknown"
                            ? "の保存結果を確認してください"
                            : activeMove.state === "conflict"
                              ? "の最新版を確認してください"
                              : "の更新に失敗しました"),
                    pendingCount > 1 ? `（${pendingCount}件を更新中）` : "",
                  ].join(" ")
                : restoreFailed
                  ? "未確定の更新を確認できませんでした"
                  : undefined
            }
          />
          {activeMove &&
            (activeMove.state === "unknown" ||
              activeMove.state === "conflict") && (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto h-7 shrink-0"
                onClick={() => void reconcileMove(activeMove)}
              >
                現在の状態を確認
              </Button>
            )}
          {activeMove?.state === "error" && !activeMove.forbidden && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto h-7 shrink-0"
              onClick={() =>
                void moveTask(
                  activeMove.task,
                  activeMove.destination,
                  false,
                  activeMove.placement,
                )
              }
            >
              再試行
            </Button>
          )}
          {restoreFailed && !activeMove && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto h-7 shrink-0"
              onClick={() => setRestoreAttempt((current) => current + 1)}
            >
              現在の状態を確認
            </Button>
          )}
        </div>
      )}
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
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
                                ? Math.max(
                                    0,
                                    page.total +
                                      (counts.get(status.value) ?? 0),
                                  )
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
                                  onQuickCreate(
                                    status.value,
                                    event.currentTarget,
                                  )
                                }
                              >
                                <PlusIcon />
                              </Button>
                            )}
                        </div>
                        <div
                          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
                          onDragOver={(event) => {
                            if (canUpdate && !isAwaitingReason) {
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
                                childCount={
                                  page?.childCounts[task.id] ??
                                  columns.find(
                                    ({ value }) =>
                                      value === moves[task.id]?.task.status,
                                  )?.childCounts[task.id]
                                }
                                displayFields={displayFields}
                                canUpdate={canUpdate}
                                isPending={moves[task.id]?.state === "pending"}
                                canMove={!moves[task.id]?.forbidden}
                                feedback={moves[task.id]?.state}
                                onReconcile={async () => {
                                  const move = moves[task.id];
                                  if (move) await reconcileMove(move);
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
                                onOpenDetail={openTask}
                                allowDetailNavigation={detailGuard.allowLeave}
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
                              error={page.error}
                              isRetrying={page.pending}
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
                                さらに表示（{page.tasks.length} / {page.total}
                                件）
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
        <InspectorFormRegistration value={detailGuard.register}>
          <TaskDetailSheet
            projectId={projectId}
            taskId={selectedTaskId}
            triggerRef={detailTrigger}
            open={Boolean(selectedTaskId)}
            allowLeave={detailGuard.allowLeave}
            onOpenChange={(open) => {
              if (!open) setSelectedTaskId(null);
            }}
          />
        </InspectorFormRegistration>
      </div>
    </div>
  );
  return (
    <GridContextMenu
      targetFrom={(element) => {
        if (element.closest("input, textarea, select, [contenteditable]"))
          return;
        const card = element.closest<HTMLElement>("[data-board-rank-id]");
        const link = card?.querySelector<HTMLAnchorElement>(
          "[data-board-task-link]",
        );
        const trigger = card?.querySelector<HTMLButtonElement>(
          "[data-board-task-id]",
        );
        if (card && link && trigger)
          return { id: Number(card.dataset.boardRankId), link, trigger };
      }}
      actions={({ id, link, trigger }) => (
        <>
          <GridContextMenuItem asChild>
            <Link
              href={`${link.pathname}${link.search}`}
              prefetch={false}
              onNavigate={(event) => {
                if (!detailGuard.allowLeave()) event.preventDefault();
              }}
            >
              詳細を開く
            </Link>
          </GridContextMenuItem>
          <GridContextMenuItem
            afterClose
            onSelect={() => openTask(id, trigger)}
          >
            概要を開く
          </GridContextMenuItem>
          <GridContextMenuItem
            onSelect={() => {
              void navigator.clipboard
                .writeText(new URL(link.pathname, link.origin).href)
                .catch(() => toast.error("リンクをコピーできませんでした"));
            }}
          >
            リンクをコピー
          </GridContextMenuItem>
        </>
      )}
    >
      {board}
    </GridContextMenu>
  );
}
