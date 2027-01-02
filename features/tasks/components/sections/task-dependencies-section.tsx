"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { TaskDependencyRead } from "@/lib/api/generated/model";

import { useCreateTaskDependency } from "../../hooks/use-create-task-dependency";
import { useDeleteTaskDependency } from "../../hooks/use-delete-task-dependency";
import { useTask } from "../../hooks/use-task";
import { useTaskDependencies } from "../../hooks/use-task-dependencies";
import { useUpdateTaskDependency } from "../../hooks/use-update-task-dependency";
import { TaskDependencyForm } from "../forms/task-dependency-form";
import { TaskIdentity } from "../shared/task-identity";

type TaskDependenciesSectionProps = {
  projectId: number;
  taskId: number;
  // The planning inspector already has navigation in its owning table.
  linkTasks?: boolean;
  canUpdate: boolean;
};

export function TaskDependenciesSection({
  projectId,
  taskId,
  linkTasks = false,
  canUpdate,
}: TaskDependenciesSectionProps) {
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const { dependencies, isLoading, error, isFetching, refetch } =
    useTaskDependencies(taskId);
  const {
    createTaskDependency,
    isPending: isCreatePending,
    error: createError,
  } = useCreateTaskDependency(projectId, taskId);
  const { deleteTaskDependency, isPending: isDeletePending } =
    useDeleteTaskDependency(projectId, taskId);
  const { updateTaskDependency, isPending: isUpdatePending } =
    useUpdateTaskDependency(projectId, taskId);

  return (
    <section className="space-y-2 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">依存関係</h2>
        {canUpdate ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCreateDialogOpen(true)}
          >
            <PlusIcon data-icon="inline-start" />
            依存関係追加
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-4">
        {error ? (
          <DataLoadError
            resourceName="依存関係"
            error={error}
            isRetrying={isFetching}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">
            依存関係を読み込んでいます。
          </p>
        ) : dependencies.length ? (
          <div className="flex flex-col gap-2">
            {dependencies.map((dependency) => (
              <TaskDependencyItem
                key={dependency.id}
                dependency={dependency}
                projectId={projectId}
                taskId={taskId}
                linkTasks={linkTasks}
                canUpdate={canUpdate}
                isDeletePending={isDeletePending}
                isUpdatePending={isUpdatePending}
                onUpdate={updateTaskDependency}
                onDelete={deleteTaskDependency}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            依存関係はありません。
          </p>
        )}
      </div>
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-h-[90dvh] w-[min(92vw,900px)] overflow-y-auto sm:max-w-none">
          <DialogHeader>
            <DialogTitle>依存関係追加</DialogTitle>
            <DialogDescription>
              作業順序に関わる依存元・依存先タスクを設定します。
            </DialogDescription>
          </DialogHeader>
          <TaskDependencyForm
            projectId={projectId}
            currentTaskId={taskId}
            isPending={isCreatePending}
            error={createError}
            onSubmit={createTaskDependency}
            onSuccess={() => setCreateDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

function TaskDependencyItem({
  projectId,
  taskId,
  linkTasks,
  dependency,
  canUpdate,
  isDeletePending,
  isUpdatePending,
  onUpdate,
  onDelete,
}: {
  projectId: number;
  taskId: number;
  linkTasks: boolean;
  dependency: TaskDependencyRead;
  canUpdate: boolean;
  isDeletePending: boolean;
  isUpdatePending: boolean;
  onUpdate: (
    dependencyId: number,
    version: number,
    lagDays: string,
  ) => Promise<unknown>;
  onDelete: (dependencyId: number) => Promise<void>;
}) {
  const [lagDays, setLagDays] = useState(String(dependency.lag_days ?? 0));
  const predecessor = useTask(dependency.predecessor_task_id);
  const successor = useTask(dependency.successor_task_id);
  const root = useRef<HTMLDivElement>(null);
  const returnLink = useListReturnLinks(
    root,
    `task-dependency:${projectId}:${taskId}:${dependency.id}`,
    linkTasks && !predecessor.isLoading && !successor.isLoading,
  );
  const isDirty = lagDays !== String(dependency.lag_days ?? 0);
  const canSubmit = isDirty && /^\d+$/.test(lagDays);
  useInspectorFormState(
    canUpdate && isDirty,
    isUpdatePending || isDeletePending,
  );
  function identity(result: ReturnType<typeof useTask>, id: number) {
    const task =
      !result.error &&
      result.task?.project_id === projectId &&
      result.task.id === id
        ? result.task
        : null;
    const label = (
      <TaskIdentity
        task={task}
        fallbackTaskId={id}
        className="font-medium"
        titleClassName="ml-1 text-muted-foreground"
      />
    );
    if (!linkTasks || !task || id === taskId) return label;
    return (
      <Link
        {...returnLink(`task:${id}`)}
        prefetch={false}
        href={`/projects/joined/${projectId}/tasks/${id}`}
        className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {label}
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-2 border-b py-2">
      <div ref={root} className="text-sm [overflow-wrap:anywhere]">
        {identity(predecessor, dependency.predecessor_task_id)}
        <span className="mx-2 text-muted-foreground">完了後に</span>
        {identity(successor, dependency.successor_task_id)}
        <span className="ml-2 text-muted-foreground">
          を開始 / ラグ {dependency.lag_days}日
        </span>
      </div>
      {canUpdate ? (
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-48 items-center gap-2">
            <Input
              inputMode="numeric"
              value={lagDays}
              aria-label="ラグ日数"
              onChange={(event) => setLagDays(event.target.value)}
            />
            <span className="text-sm text-muted-foreground">日</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canSubmit || isUpdatePending}
              onClick={() =>
                onUpdate(dependency.id, dependency.version, lagDays).catch(
                  () => undefined,
                )
              }
            >
              更新
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletePending}
              onClick={() => onDelete(dependency.id).catch(() => undefined)}
            >
              <Trash2Icon data-icon="inline-start" />
              削除
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
