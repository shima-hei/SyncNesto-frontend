"use client";

import { useState } from "react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Skeleton } from "@/components/ui/skeleton";
import { canViewTask } from "@/features/auth/utils/authorization";
import { useUrlTabState } from "@/hooks/use-url-tab-state";
import type { ProjectRead } from "@/lib/api/generated/model";
import { useReadProjectOverviewProjectsProjectIdOverviewGet } from "@/lib/api/generated/projects/projects";
import {
  useListMilestonesProjectsProjectIdMilestonesGet,
  useListPhasesProjectsProjectIdPhasesGet,
} from "@/lib/api/generated/tasks/tasks";

import { useCurrentProjectRole } from "../../hooks/use-current-project-role";
import { useProject } from "../../hooks/use-project";
import {
  ProjectAttentionDetails,
  type AttentionTarget,
} from "./project-attention-details";
import { ProjectAttentionSection } from "./project-attention-section";
import {
  PROJECT_DETAIL_TABS,
  ProjectDetailTabs,
  ProjectRecentActivities,
} from "./project-detail-tabs";
import { ProjectMetrics } from "./project-metrics";
import { ProjectOverviewHeader } from "./project-overview-header";
import { ProjectPositionSection } from "./project-position-section";

export function JoinedProjectDetailPage({ projectId }: { projectId: number }) {
  const { project, isLoading, error, refetch, isFetching } =
    useProject(projectId);
  if (isLoading) return <JoinedProjectDetailSkeleton />;
  if (error || !project)
    return (
      <DataLoadError
        resourceName="プロジェクト情報"
        error={error}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  return <ProjectOverview project={project} />;
}

function ProjectOverview({ project }: { project: ProjectRead }) {
  const projectId = project.id;
  // 期限の判定をブラウザの地域の今日に合わせる。
  const [timezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tokyo",
  );
  const overview = useReadProjectOverviewProjectsProjectIdOverviewGet(
    projectId,
    { timezone },
    { query: { retry: false } },
  );
  const role = useCurrentProjectRole(projectId);
  const canViewTasks = canViewTask(role.currentProjectRole);
  const [tab, setTab] = useUrlTabState({
    values: PROJECT_DETAIL_TABS,
    defaultValue: "requirements",
    paramName: "detail",
  });
  const [target, setTarget] = useState<AttentionTarget | null>(null);
  const openAttention = (kind?: string) => {
    const next = kind ?? data?.attention_groups[0]?.kind;
    setTarget(next ? { kind: next } : null);
    setTab("attention");
  };
  const data = overview.data;
  const pending = overview.isPending ? (
    <Skeleton className="h-32" aria-label="プロジェクト状況を読み込み中" />
  ) : (
    <DataLoadError
      resourceName="プロジェクト状況"
      error={overview.error}
      onRetry={() => void overview.refetch()}
      isRetrying={overview.isFetching}
    />
  );
  return (
    <div className="@container/overview flex min-w-0 flex-col gap-5">
      <ProjectOverviewHeader project={project} canViewTasks={canViewTasks} />
      {role.isLoading ? (
        <Skeleton className="h-72" aria-label="現在地を読み込み中" />
      ) : canViewTasks && !(data && !data.tasks) ? (
        <ProjectPosition
          project={project}
          tasks={data?.tasks}
          today={data?.today ?? browserToday(timezone)}
          isLoading={overview.isPending}
        />
      ) : null}
      {data ? (
        <>
          <ProjectAttentionSection
            groups={data.attention_groups}
            today={data.today}
            onOpen={openAttention}
          />
          <ProjectMetrics projectId={projectId} data={data} />
        </>
      ) : (
        pending
      )}
      <ProjectDetailTabs
        projectId={projectId}
        value={tab}
        onValueChange={(value) => {
          setTarget(null);
          setTab(value);
        }}
        attention={
          data ? (
            <ProjectAttentionDetails
              projectId={projectId}
              groups={data.attention_groups}
              today={data.today}
              target={target}
            />
          ) : (
            pending
          )
        }
        activities={
          data ? (
            <ProjectRecentActivities
              projectId={projectId}
              items={data.activities}
            />
          ) : (
            pending
          )
        }
      />
    </div>
  );
}

function ProjectPosition({
  project,
  tasks,
  today,
  isLoading,
}: Pick<
  Parameters<typeof ProjectPositionSection>[0],
  "project" | "tasks" | "today"
> & { isLoading: boolean }) {
  const phases = useListPhasesProjectsProjectIdPhasesGet(
    project.id,
    { page_size: 100 },
    { query: { retry: false } },
  );
  const milestones = useListMilestonesProjectsProjectIdMilestonesGet(
    project.id,
    { query: { retry: false } },
  );
  if (isLoading || phases.isPending || milestones.isPending)
    return <Skeleton className="h-72" aria-label="現在地を読み込み中" />;
  if (!phases.data || !milestones.data) {
    const failed = phases.data ? milestones : phases;
    return (
      <DataLoadError
        resourceName="工程と節目"
        error={failed.error}
        onRetry={() => {
          if (!phases.data) void phases.refetch();
          if (!milestones.data) void milestones.refetch();
        }}
        isRetrying={phases.isFetching || milestones.isFetching}
      />
    );
  }
  return (
    <ProjectPositionSection
      project={project}
      phases={phases.data.items}
      milestones={milestones.data}
      tasks={tasks}
      today={today}
    />
  );
}

const browserToday = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

function JoinedProjectDetailSkeleton() {
  return (
    <div
      className="flex flex-col gap-5"
      aria-label="プロジェクト概要を読み込み中"
    >
      <Skeleton className="h-16 w-full max-w-2xl" />
      <Skeleton className="h-72 w-full" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}
