"use client";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { OverviewReturn } from "@/components/shared/navigation/overview-return";
import { RelatedSpecifications } from "@/features/specifications/components/related-specifications";
import { RelatedQaSection } from "@/features/qa/components/sections/related-qa-section";
import { TaskTodosSection } from "@/features/todos/components/task-todos-section";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { createTaskOrigin } from "@/lib/navigation/task-origin";
import { TaskRequirementLinks } from "../shared/task-requirement-links";

import { TaskDuplicateCheck } from "../shared/task-duplicate-check";
import { type ReactNode, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { readTaskCreateReturn } from "../../lib/task-create-route";
import { getTaskTypeLabel } from "../../constants/task-options";
import type { TaskEditSection } from "../../lib/task-mappers";
import { TaskPhaseCell } from "../shared/task-phase-cell";
import { usePlanningPhases } from "../../hooks/use-planning-phases";
import { ActivityPanel } from "@/components/shared/detail/activity-panel";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CopyIcon,
  EllipsisIcon,
  Trash2Icon,
} from "lucide-react";

import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  canCreateTask,
  canCommentTask,
  canDeleteTask,
  canUpdateTask,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { formatDate, formatDateTime } from "@/lib/format/date";
import { formatEffortMetric, effortBasisLabel } from "../../lib/task-effort";
import type { TaskRead } from "@/lib/api/generated/model";

import { useDeleteTask } from "../../hooks/use-delete-task";
import { useDuplicateTask } from "../../hooks/use-duplicate-task";
import { useProjectTask } from "../../hooks/use-task";
import { TaskLoadError } from "../shared/task-load-error";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import {
  getTaskEstimateHref,
  planningRowAnchor,
} from "../../lib/planning-route";
import { TaskEditableSection } from "../forms/task-editable-section";
import { TaskAssignee } from "@/components/shared/display/task-assignee";
import { TaskRequirementEditor } from "../forms/task-requirement-editor";
import { TaskDependenciesSection } from "../sections/task-dependencies-section";
import { TaskDescriptionSection } from "../sections/task-description-section";
import { TaskChangeLogsSection } from "../sections/task-change-logs-section";
import { TaskCommentsSection } from "../sections/task-comments-section";
import { TaskHierarchySection } from "../sections/task-hierarchy-section";
import { TaskTestCasesSection } from "../sections/task-test-cases-section";
import {
  TaskFlagBadges,
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTags,
} from "../shared/task-badges";

type TaskDetailPageProps = {
  projectId: number;
  taskId: number;
};

export function TaskDetailPage(props: TaskDetailPageProps) {
  const { register } = useInspectorFormGuard();
  return (
    <InspectorFormRegistration value={register}>
      <TaskDetailBody {...props} />
    </InspectorFormRegistration>
  );
}

function TaskDetailBody({ projectId, taskId }: TaskDetailPageProps) {
  const params = useSearchParams();
  const planningPath = `/projects/joined/${projectId}/planning`;
  const fromPlanning = params.get("returnTo")?.split("?")[0] === planningPath;
  const rowAnchor = fromPlanning
    ? planningRowAnchor(params.get("returnTo"))
    : "";
  const { returnTo } = useListNavigation(
    fromPlanning
      ? planningPath
      : `/projects/joined/${projectId}/tasks?tab=list`,
  );
  const createReturn = readTaskCreateReturn(
    projectId,
    params.get("createReturn"),
  );
  const [activity, setActivity] = useState("all");
  const phases = usePlanningPhases(projectId);
  const origin = createTaskOrigin(projectId, taskId, returnTo);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const { getTaskUserLabel, usersById } = useTaskUserMap(projectId);
  const query = useProjectTask(projectId, taskId);
  const { task, isLoading } = query;
  const { task: parentTask } = useProjectTask(projectId, task?.parent_task_id);
  const { deleteTask, isPending: isDeletePending } = useDeleteTask(
    projectId,
    taskId,
  );
  const actions = useRef<HTMLButtonElement>(null);
  const propertiesRoot = useRef<HTMLElement>(null);
  const returnLink = useListReturnLinks(
    propertiesRoot,
    `task-properties:${projectId}:${taskId}`,
    !!task && !isLoading,
  );
  const {
    duplicateTask,
    isPending: isDuplicatePending,
    check,
  } = useDuplicateTask(projectId, taskId);
  const canCreate = canCreateTask(currentProjectRole);
  const canUpdate = canUpdateTask(currentProjectRole);

  if (isLoading) {
    return <TaskDetailSkeleton />;
  }

  if (!task) return <TaskLoadError query={query} />;

  const canDelete = canDeleteTask(currentProjectRole);
  const edit = (section: TaskEditSection, label: string, value?: ReactNode) => (
    <TaskEditableSection
      task={task}
      section={section}
      label={label}
      canUpdate={canUpdate}
    >
      {value}
    </TaskEditableSection>
  );
  const properties = (
    <>
      <TaskProperty label="ステータス">
        {edit(
          "status",
          "ステータスを編集",
          <TaskStatusBadge status={task.status} />,
        )}
      </TaskProperty>
      <TaskProperty label="担当者">
        {edit(
          "assignee",
          "担当者を編集",
          <TaskAssignee
            userId={task.assignee_id}
            user={
              task.assignee_id ? usersById.get(task.assignee_id) : undefined
            }
          />,
        )}
      </TaskProperty>
      <TaskProperty label="優先度">
        {edit(
          "priority",
          "優先度を編集",
          <TaskPriorityBadge priority={task.priority} />,
        )}
      </TaskProperty>
      <TaskProperty label="種別">
        {edit(
          "type",
          "種別を編集",
          getTaskTypeLabel(task.task_type, task.task_type_name),
        )}
      </TaskProperty>
      <TaskProperty label="工程">
        <TaskPhaseCell
          task={task}
          quiet
          wrapLabel
          phases={phases.data ?? []}
          editable={canUpdate && phases.isSuccess}
        />
      </TaskProperty>
      <TaskProperty label="開始日">
        {edit("startDate", "開始日を編集", formatDate(task.start_date))}
      </TaskProperty>
      <TaskProperty label="終了予定日">
        {edit("dueDate", "終了予定日を編集", formatDate(task.due_date))}
      </TaskProperty>
      <TaskProperty label="親タスク">
        {task.parent_task_id ? (
          <Link
            className="break-words underline-offset-4 hover:underline"
            {...returnLink(`parent:${task.parent_task_id}`)}
            href={`/projects/joined/${projectId}/tasks/${task.parent_task_id}`}
          >
            {getTaskReferenceLabel(parentTask, task.parent_task_id)}
          </Link>
        ) : (
          "なし"
        )}
      </TaskProperty>
      <TaskProperty label="進捗率">
        {edit("progress", "進捗率を編集", `${task.progress_percent ?? 0}%`)}
      </TaskProperty>
      <TaskProperty label="タグ">
        {task.tags?.length ? <TaskTags tags={task.tags} /> : "未設定"}
      </TaskProperty>
    </>
  );
  return (
    <div
      key={task.id}
      className="@container/task-detail flex min-w-0 flex-col gap-4"
    >
      <OverviewReturn projectId={projectId} />
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={createReturn ?? returnTo + rowAnchor}>
          <ArrowLeftIcon aria-hidden />
          {createReturn
            ? "起票元へ戻る"
            : fromPlanning
              ? "計画へ戻る"
              : "タスク一覧へ戻る"}
        </Link>
      </Button>
      <header className="flex items-start justify-between gap-3 border-b pb-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium tabular-nums text-muted-foreground">
            {task.task_code}
          </p>
          {edit("title", "タスク名を編集")}
          <TaskFlagBadges
            isOverdue={task.is_overdue}
            isBlocked={task.is_blocked}
          />
        </div>
        {(canCreate || canDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="outline"
                ref={actions}
                aria-label="タスクの操作"
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canCreate && (
                <DropdownMenuItem
                  disabled={isDuplicatePending || !!check.title}
                  onSelect={() =>
                    void duplicateTask(task).catch(() => undefined)
                  }
                >
                  <CopyIcon />
                  複製
                </DropdownMenuItem>
              )}
              {canDelete && (
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setDeleteDialogOpen(true)}
                >
                  <Trash2Icon />
                  削除
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      {canCreate && check.title && (
        <TaskDuplicateCheck
          projectId={projectId}
          title={check.title}
          storageError={check.storageError}
          onResume={() => {
            check.record(null);
            actions.current?.focus();
          }}
        />
      )}
      <div className="grid min-w-0 items-start gap-x-8 gap-y-5 @min-[57rem]/task-detail:grid-cols-[minmax(0,1fr)_19rem] @min-[57rem]/task-detail:grid-rows-[max-content_1fr] @min-[68rem]/task-detail:grid-cols-[8.5rem_minmax(0,1fr)_19rem]">
        <nav
          aria-label="タスク詳細の目次"
          className="flex flex-wrap gap-1 border-b pb-2 @min-[57rem]/task-detail:col-span-2 @min-[68rem]/task-detail:col-span-1 @min-[68rem]/task-detail:sticky @min-[68rem]/task-detail:top-4 @min-[68rem]/task-detail:row-span-2 @min-[68rem]/task-detail:flex-col @min-[68rem]/task-detail:border-b-0"
        >
          {(
            [
              ["task-description", "説明・親子"],
              ["task-properties", "プロパティ・工数"],
              ["task-related", "関連要件"],
              ["task-dependencies", "依存関係"],
              ["task-activity", "アクティビティ"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              asChild
              variant="ghost"
              size="sm"
              className="justify-start px-2"
            >
              <a href={`#${id}`}>{label}</a>
            </Button>
          ))}
        </nav>
        <div
          id="task-description"
          tabIndex={-1}
          className="min-w-0 scroll-mt-4 space-y-4 @min-[57rem]/task-detail:col-start-1 @min-[57rem]/task-detail:row-start-2 @min-[68rem]/task-detail:col-start-2 @min-[68rem]/task-detail:row-start-1"
        >
          <TaskDescriptionSection
            key={task.id}
            task={task}
            canUpdate={canUpdate}
          />
          <TaskHierarchySection
            key={task.id}
            projectId={projectId}
            task={task}
            canCreate={canCreate}
          />
        </div>

        <aside
          ref={propertiesRoot}
          id="task-properties"
          tabIndex={-1}
          aria-label="プロパティと工数"
          className="min-w-0 scroll-mt-4 space-y-5 border-y py-4 @min-[57rem]/task-detail:col-start-2 @min-[57rem]/task-detail:row-span-2 @min-[57rem]/task-detail:row-start-2 @min-[68rem]/task-detail:col-start-3 @min-[68rem]/task-detail:row-start-1 @min-[57rem]/task-detail:border-y-0 @min-[57rem]/task-detail:border-l @min-[57rem]/task-detail:py-0 @min-[57rem]/task-detail:pl-5"
        >
          <section className="space-y-2">
            <TaskEditableSection
              task={task}
              section="properties"
              heading="プロパティ"
              label="プロパティを編集"
              canUpdate={canUpdate}
            >
              <dl>{properties}</dl>
            </TaskEditableSection>
          </section>
          <section className="space-y-2 border-t pt-4">
            <div className="flex min-h-7 items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">見積</h2>
              <Button
                asChild
                size="icon-sm"
                variant="ghost"
                className="shrink-0 text-muted-foreground"
              >
                <Link
                  href={getTaskEstimateHref(projectId, task.id)}
                  aria-label={canUpdate ? "見積を入力" : "見積を確認"}
                  title={canUpdate ? "見積を入力" : "見積を確認"}
                >
                  <ArrowUpRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
            <dl>
              <TaskProperty label="見積工数">
                {formatMinutes(task.estimated_minutes)}
              </TaskProperty>
              <TaskProperty label="見積の根拠">
                {effortBasisLabel(task.estimated_basis)}
              </TaskProperty>
              <TaskProperty label="子を含む見積">
                {formatEffortMetric(task.effort_totals?.estimated)}
              </TaskProperty>
            </dl>
          </section>
          <section className="space-y-2 border-t pt-4">
            <TaskEditableSection
              task={task}
              section="actual"
              heading="実績"
              label="実績を編集"
              canUpdate={canUpdate}
            >
              <dl>
                <TaskProperty label="実績工数">
                  {formatMinutes(task.actual_minutes)}
                </TaskProperty>
                <TaskProperty label="実績の根拠">
                  {effortBasisLabel(task.actual_basis)}
                </TaskProperty>
                <TaskProperty label="子を含む実績">
                  {formatEffortMetric(task.effort_totals?.actual)}
                </TaskProperty>
                <TaskProperty label="実績開始日">
                  {formatDate(task.actual_start_date)}
                </TaskProperty>
                <TaskProperty label="実績終了日">
                  {formatDate(task.actual_end_date)}
                </TaskProperty>
              </dl>
            </TaskEditableSection>
          </section>
          <details className="border-t pt-3 text-sm">
            <summary className="cursor-pointer font-medium">管理情報</summary>
            <dl className="mt-2">
              <TaskProperty label="報告者">
                {edit(
                  "reporter",
                  "報告者を編集",
                  task.reporter_id
                    ? getTaskUserLabel(task.reporter_id)
                    : "未設定",
                )}
              </TaskProperty>
              <TaskProperty label="登録日時">
                <time dateTime={task.created_at}>
                  {formatDateTime(task.created_at)}
                </time>
              </TaskProperty>
              <TaskProperty label="更新日時">
                <time dateTime={task.updated_at}>
                  {formatDateTime(task.updated_at)}
                </time>
              </TaskProperty>
              <TaskProperty label="並び順">{task.sort_order ?? 0}</TaskProperty>
            </dl>
          </details>
        </aside>

        <div className="min-w-0 space-y-5 @min-[57rem]/task-detail:col-start-1 @min-[57rem]/task-detail:row-start-3 @min-[68rem]/task-detail:col-start-2 @min-[68rem]/task-detail:row-start-2">
          <section
            id="task-related"
            tabIndex={-1}
            className="scroll-mt-4 space-y-2 border-t pt-4"
          >
            <h2 className="text-sm font-semibold">関連要件</h2>
            {task.requirements?.length ? (
              <TaskRequirementLinks
                requirements={task.requirements}
                origin={origin}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                関連要件はありません。
              </p>
            )}
            {canUpdate && <TaskRequirementEditor key={task.id} task={task} />}
          </section>
          <div id="task-dependencies" tabIndex={-1} className="scroll-mt-4">
            <TaskDependenciesSection
              linkTasks
              projectId={projectId}
              taskId={taskId}
              canUpdate={canUpdate}
            />
          </div>
          <RelatedSpecifications
            projectId={projectId}
            origin={origin}
            targetType="task"
            targetId={String(taskId)}
          />
          <TaskTodosSection projectId={projectId} taskId={taskId} />
          <RelatedQaSection
            projectId={projectId}
            target={{ kind: "task", id: String(taskId) }}
            targetLabel={`${task.task_code} ${task.title}`}
          />
          {task.task_type === "bug" && (
            <TaskTestCasesSection projectId={projectId} taskId={taskId} />
          )}

          <ActivityPanel
            id="task-activity"
            value={activity}
            onValueChange={setActivity}
            supportsCombined
            comments={
              <TaskCommentsSection
                projectId={projectId}
                task={task}
                taskId={taskId}
                canComment={canCommentTask(currentProjectRole)}
                canUpdateStatus={canUpdate}
                activity={activity === "all"}
                onShowHistory={() => setActivity("history")}
                embedded
              />
            }
            history={<TaskChangeLogsSection taskId={taskId} />}
          />
        </div>
      </div>

      <ResourceDeleteDialog
        open={deleteDialogOpen}
        returnFocus={() => actions.current}
        onOpenChange={(open) => !open && setDeleteDialogOpen(false)}
        resourceName="タスク"
        description="タスクを削除します。保持期限内はごみ箱から復元できます。"
        isPending={isDeletePending}
        onConfirm={async () => {
          await deleteTask();
          setDeleteDialogOpen(false);
        }}
      />
    </div>
  );
}

function TaskProperty({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[6.25rem_minmax(0,1fr)] items-baseline gap-2 py-1 text-sm">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

const formatMinutes = (value: number | null | undefined) =>
  value == null ? "未入力" : `${value} 分`;

function TaskDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

const getTaskReferenceLabel = (
  task: TaskRead | null,
  fallbackTaskId?: number | null,
) => {
  if (task) {
    return `${task.task_code} ${task.title}`;
  }

  return fallbackTaskId ? `タスクID: ${fallbackTaskId}` : "-";
};
