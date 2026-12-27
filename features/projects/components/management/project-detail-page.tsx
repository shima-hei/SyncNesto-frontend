"use client";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { transientManagementError } from "@/lib/management-form";

import { useManagementNavigation } from "@/hooks/use-management-navigation";

import { useRef, useState } from "react";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import Link from "next/link";
import { SettingsIcon, Trash2Icon, UsersIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/layout/page-header";
import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { getProjectFormValues } from "../../constants/project-form";
import { useDeleteProject } from "../../hooks/use-delete-project";
import { useProject } from "../../hooks/use-project";
import { useUpdateProject } from "../../hooks/use-update-project";
import { ProjectForm } from "../forms/project-form";

type ProjectDetailPageProps = {
  projectId: number;
};

export function ProjectDetailPage({ projectId }: ProjectDetailPageProps) {
  const { returnTo } = useManagementNavigation("/projects/management");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const { project, isLoading, error, refetch, isFetching } =
    useProject(projectId);
  const {
    updateProject,
    conflictCurrent,
    resetConflict,
    isPending,
    error: updateError,
  } = useUpdateProject(projectId);
  const { deleteProject, isPending: isDeletePending } =
    useDeleteProject(projectId);
  const root = useRef<HTMLDivElement>(null);
  const returnLink = useListReturnLinks(
    root,
    `project-management:${projectId}`,
    !!project && !isLoading && !isFetching,
  );

  if (isLoading) {
    return <ProjectDetailSkeleton />;
  }

  const loadError = (
    <DataLoadError
      resourceName="プロジェクト情報"
      error={error}
      isRetrying={isFetching}
      onRetry={() => void refetch()}
    />
  );
  if (!project || (error && !transientManagementError(error))) return loadError;

  return (
    <div ref={root} className="flex flex-col gap-6">
      {error && loadError}
      <PageHeader
        title={project.name}
        description={project.project_code}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={returnTo}>プロジェクト一覧へ戻る</Link>
            </Button>
            <Button asChild variant="outline">
              <Link
                {...returnLink("navigation")}
                href={`/projects/joined/${project.id}/navigation`}
              >
                <SettingsIcon data-icon="inline-start" />
                案件メニュー設定
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link
                {...returnLink("members")}
                href={`/projects/management/${project.id}/members`}
              >
                <UsersIcon data-icon="inline-start" />
                メンバー管理
              </Link>
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2Icon data-icon="inline-start" />
              削除
            </Button>
          </>
        }
      />

      <ProjectForm
        key={project.id}
        mode="update"
        version={project.version}
        returnHref={returnTo}
        initialValues={getProjectFormValues(project)}
        isPending={isPending}
        error={updateError}
        conflict={
          conflictCurrent
            ? {
                values: getProjectFormValues(conflictCurrent),
                version: conflictCurrent.version,
              }
            : undefined
        }
        onCloseConflict={resetConflict}
        onSubmit={updateProject}
      />

      <ResourceDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        resourceName="プロジェクト"
        description="削除すると元に戻せません。関連するメンバー情報も利用できなくなります。"
        isPending={isDeletePending}
        onConfirm={deleteProject}
      />
    </div>
  );
}

function ProjectDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-96 w-full max-w-2xl" />
    </div>
  );
}
