"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  MutationFeedback,
  type MutationState,
} from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { EllipsisIcon, PanelRightIcon } from "lucide-react";
import type { TaskRead } from "@/lib/api/generated/model";
import { formatDate } from "@/lib/format/date";

import { getNextTaskBoardStatus } from "../../constants/task-options";
import { isTaskBoardInteractiveTarget } from "../../lib/task-board";
import {
  TaskFlagBadges,
  TaskPriorityBadge,
  TaskRequirementBadges,
  TaskTags,
  TaskTypeBadge,
} from "../shared/task-badges";
import { getTaskParentSummary } from "../../lib/task-list-scope";
import type { TaskBoardDisplayFields } from "./task-board-display-settings";

export function TaskBoardCard({
  projectId,
  task,
  childCount,
  displayFields,
  canUpdate,
  canMove,
  isPending,
  feedback,
  onReconcile,
  moveStatuses,
  assignee,
  onMove,
  reorder,
  onOpenDetail,
  allowDetailNavigation,
  onBrowseChildren,
}: {
  projectId: number;
  task: TaskRead;
  childCount?: number;
  displayFields: TaskBoardDisplayFields;
  canUpdate: boolean;
  canMove: boolean;
  isPending: boolean;
  feedback?: MutationState;
  onReconcile: () => Promise<void>;
  moveStatuses: readonly { value: string; label: string }[];
  assignee: ReactNode;
  onMove: (status: string) => Promise<unknown>;
  reorder: { label: string; move: () => Promise<unknown> }[];
  onOpenDetail: (taskId: number, trigger: HTMLButtonElement | null) => void;
  allowDetailNavigation: () => boolean;
  onBrowseChildren: (taskId: number) => void;
}) {
  const { withReturn } = useListNavigation(
    `/projects/joined/${projectId}/tasks`,
  );
  const detailHref = withReturn(
    `/projects/joined/${projectId}/tasks/${task.id}`,
  );
  const guardDetailNavigation = (event: { preventDefault: () => void }) => {
    if (!allowDetailNavigation()) event.preventDefault();
  };
  const parent = getTaskParentSummary(task);
  const nextStatus = getNextTaskBoardStatus(task.status);
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const selectedMove = useRef<(() => Promise<unknown>) | null>(null);
  const selectStatus = (status: string) => {
    const move = () => onMove(status);
    if (status === "returned") selectedMove.current = move;
    else void move().catch(() => undefined);
  };
  const otherStatuses = moveStatuses.filter(
    (status) => status.value !== task.status,
  );
  const handleOpenDetail = (event: React.MouseEvent<HTMLElement>) => {
    if (isTaskBoardInteractiveTarget(event.target)) {
      return;
    }

    onOpenDetail(task.id, detailTrigger.current);
  };

  const needsReconciliation = feedback === "unknown" || feedback === "conflict";
  const moveAllowed =
    canUpdate && canMove && !isPending && !needsReconciliation;
  const progress = displayFields.has("progress") ? task.progress_percent : null;
  const start = displayFields.has("start") ? task.start_date : null;
  return (
    <article
      data-board-rank-id={task.id}
      tabIndex={-1}
      data-saving={
        feedback === "pending" || feedback === "unknown" ? "true" : undefined
      }
      draggable={moveAllowed}
      data-draggable={moveAllowed ? "true" : undefined}
      className="flex min-h-24 shrink-0 flex-col gap-1.5 rounded-md border bg-card px-2.5 py-2 text-card-foreground data-[draggable=true]:cursor-grab data-[saving=true]:border-ring data-[saving=true]:ring-1 data-[saving=true]:ring-inset data-[saving=true]:ring-ring"
      onClick={handleOpenDetail}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", String(task.id));
        event.dataTransfer.effectAllowed = "move";
      }}
    >
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
          {task.task_code ?? "未採番"}
        </span>
        <div className="flex items-center gap-1.5">
          {feedback && feedback !== "idle" && (
            <MutationFeedback
              announce={false}
              state={feedback}
              label={
                feedback === "pending"
                  ? "更新中"
                  : feedback === "unknown"
                    ? "結果不明"
                    : undefined
              }
            />
          )}
          <TaskPriorityBadge priority={task.priority} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`${task.title}の操作`}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={() => {
                const move = selectedMove.current;
                selectedMove.current = null;
                if (move)
                  requestAnimationFrame(
                    () => void move().catch(() => undefined),
                  );
              }}
            >
              <DropdownMenuItem asChild>
                <Link
                  href={detailHref}
                  prefetch={false}
                  onNavigate={guardDetailNavigation}
                >
                  詳細ページを開く
                </Link>
              </DropdownMenuItem>
              {task.has_children && (
                <DropdownMenuItem onSelect={() => onBrowseChildren(task.id)}>
                  子を見る
                </DropdownMenuItem>
              )}
              {task.parent_task_id && (
                <DropdownMenuItem asChild>
                  <Link
                    href={withReturn(
                      `/projects/joined/${projectId}/tasks/${task.parent_task_id}`,
                    )}
                    onNavigate={guardDetailNavigation}
                  >
                    親を開く{parent?.title ? ` · ${parent.title}` : ""}
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuLabel className="max-w-64 font-normal whitespace-normal">
                <TaskTypeBadge
                  type={task.task_type}
                  name={task.task_type_name}
                />
                <p className="py-1">
                  進捗{" "}
                  {task.progress_percent == null
                    ? "未入力"
                    : `${task.progress_percent}%`}
                  {task.start_date && ` · 開始 ${formatDate(task.start_date)}`}
                </p>
                <TaskRequirementBadges requirements={task.requirements} />
                <TaskTags tags={task.tags} />
              </DropdownMenuLabel>
              {canUpdate && otherStatuses.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>状態を変更</DropdownMenuLabel>
                    {nextStatus && (
                      <DropdownMenuItem
                        disabled={!moveAllowed}
                        onSelect={() => selectStatus(nextStatus.value)}
                      >
                        {nextStatus.label}へ
                      </DropdownMenuItem>
                    )}
                    {otherStatuses.map((status) => (
                      <DropdownMenuItem
                        key={status.value}
                        disabled={!moveAllowed}
                        onSelect={() => selectStatus(status.value)}
                      >
                        {status.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </>
              )}
              {canUpdate && reorder.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>列内の並び順</DropdownMenuLabel>
                    {reorder.map(({ label, move }) => (
                      <DropdownMenuItem
                        key={label}
                        disabled={!moveAllowed}
                        onSelect={() => void move().catch(() => undefined)}
                      >
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </>
              )}
              {canUpdate && needsReconciliation && (
                <DropdownMenuItem onSelect={() => void onReconcile()}>
                  現在の状態を確認
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex min-w-0 items-start justify-between gap-1.5">
        <Link
          href={detailHref}
          data-board-task-link=""
          prefetch={false}
          draggable={false}
          title={task.title}
          className="line-clamp-2 min-w-0 rounded text-sm font-medium wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          onNavigate={guardDetailNavigation}
        >
          {task.title}
        </Link>
        <Button
          ref={detailTrigger}
          data-board-task-id={task.id}
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={`${task.title}の概要を開く`}
          aria-haspopup="dialog"
          title="概要を開く"
          className="-my-0.5 shrink-0"
          onClick={(event) => onOpenDetail(task.id, event.currentTarget)}
        >
          <PanelRightIcon aria-hidden />
        </Button>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <TaskFlagBadges
          isOverdue={task.is_overdue}
          isBlocked={task.is_blocked}
        />
        {displayFields.has("tags") && (
          <TaskTags tags={task.tags?.slice(0, 1)} />
        )}
        {task.has_children && (
          <span>
            {childCount ? `子タスク ${childCount}件` : "子タスクあり"}
          </span>
        )}
        {task.due_date && (
          <span title="終了予定日">{formatDate(task.due_date)}</span>
        )}
        {task.assignee_id != null && (
          <span className="ml-auto flex min-w-0 items-center">{assignee}</span>
        )}
      </div>
      {displayFields.has("parent") && parent?.title && (
        <p
          className="truncate text-xs text-muted-foreground"
          title={parent.title}
        >
          親 {parent.title}
        </p>
      )}
      {(progress != null || start) && (
        <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          {progress != null && <span>進捗 {progress}%</span>}
          {start && <span>開始 {formatDate(start)}</span>}
        </div>
      )}
    </article>
  );
}
