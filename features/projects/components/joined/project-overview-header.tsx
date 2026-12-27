"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ListChecksIcon } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import type { ProjectRead } from "@/lib/api/generated/model";
import { listTasksProjectsProjectIdTasksGet } from "@/lib/api/generated/tasks/tasks";
import { cn } from "@/lib/utils";

import { ProjectStatusBadge } from "../shared/project-status-badge";

export function ProjectOverviewHeader({
  project,
  canViewTasks,
}: {
  project: ProjectRead;
  canViewTasks: boolean;
}) {
  return (
    <PageHeader
      title={project.name}
      metadata={
        <div className="flex flex-col gap-2">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="wrap-anywhere">{project.project_code}</span>
            <ProjectStatusBadge status={project.status} />
          </p>
          {project.description ? (
            <ProjectDescription text={project.description} />
          ) : null}
        </div>
      }
      actions={
        canViewTasks ? <MyTasksLink projectId={project.id} /> : undefined
      }
    />
  );
}

// 長い説明で現在地が画面の下へ押し出されないよう、初めは2行だけ見せる。
function ProjectDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 100 || text.trim().split("\n").length > 2;
  return (
    <div className="flex max-w-[80ch] flex-col items-start gap-1 text-sm">
      <p
        id="project-description"
        className={cn(
          "leading-6 whitespace-pre-wrap wrap-anywhere",
          long && !expanded && "line-clamp-2",
        )}
      >
        {text}
      </p>
      {long ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="project-description"
          onClick={() => setExpanded((value) => !value)}
          className="cursor-pointer rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {expanded ? "説明をたたむ" : "説明をすべて表示"}
        </button>
      ) : null}
    </div>
  );
}

// 件数は、開いた先の一覧と同じ条件（本人が担当・完了と中止以外）で数える。
function MyTasksLink({ projectId }: { projectId: number }) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const tasks = useQuery({
    queryKey: ["project-my-task-count", tenant?.id, user?.id, projectId],
    queryFn: ({ signal }) =>
      listTasksProjectsProjectIdTasksGet(
        projectId,
        {
          assignee_id: user?.id,
          exclude_statuses: ["done", "cancelled"],
          page_size: 1,
        },
        { signal },
      ),
    enabled: Boolean(user),
    retry: false,
  });
  return (
    <Button
      asChild
      variant="outline"
      className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
    >
      <Link
        href={`/projects/joined/${projectId}/tasks?assignee=me&excludeStatuses=done&excludeStatuses=cancelled`}
      >
        <ListChecksIcon data-icon="inline-start" />
        自分のタスク
        {tasks.data && !tasks.isError ? (
          <span className="font-semibold tabular-nums">
            {tasks.data.total}件
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
