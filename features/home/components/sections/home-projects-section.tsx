"use client";

import Link from "next/link";

import { RatioMeter } from "@/components/shared/display/ratio-meter";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { HomeProjectRead } from "@/lib/api/generated/model";

import type { useHomeProjects } from "../../hooks/use-home";

export function HomeProjectsSection({
  query,
}: {
  query: ReturnType<typeof useHomeProjects>;
}) {
  return (
    <Card className="h-full">
      <CardContent className="flex flex-col gap-3">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">参加中の案件</h2>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="ml-auto h-auto min-h-7 max-w-full shrink -mr-2.5 whitespace-normal"
          >
            <Link href="/projects/joined">
              すべての案件
              {query.data ? `（${query.data.total}件）` : ""}
            </Link>
          </Button>
        </div>
        {query.isPending ? (
          <Skeleton className="h-36 w-full" />
        ) : !query.data ? (
          <DataLoadError
            resourceName="参加中の案件"
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        ) : query.data.items.length > 0 ? (
          <ul className="grid gap-3 @min-[40rem]/home:grid-cols-3">
            {query.data.items.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </ul>
        ) : (
          <EmptyState message="参加中の案件はありません。" className="py-4" />
        )}
      </CardContent>
    </Card>
  );
}

function ProjectCard({ project }: { project: HomeProjectRead }) {
  const href = `/projects/joined/${project.id}`;
  const stats = project.tasks;
  return (
    <li className="relative flex min-w-0 flex-col justify-between gap-3 rounded-lg border p-3 hover:bg-muted/50">
      <Link
        href={href}
        className="line-clamp-2 @max-[16rem]/home:line-clamp-none rounded-sm text-sm font-semibold wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {project.name}
      </Link>
      {stats ? (
        <>
          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <p className="flex flex-wrap justify-between gap-x-2">
              <span>タスク完了</span>
              <span className="tabular-nums">
                {stats.done_count} / {stats.total_count}件
              </span>
            </p>
            <RatioMeter value={stats.done_count} total={stats.total_count} />
          </div>
          <p className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <Link
              href={`${href}/tasks?assignee=me`}
              aria-label={`${project.name}の自分のタスク ${stats.my_open_count}件`}
              className="relative z-10 underline-offset-4 hover:underline focus-visible:underline"
            >
              自分 {stats.my_open_count}件
            </Link>
            <span
              className={
                stats.overdue_count > 0
                  ? "text-[var(--status-warning-fg)]"
                  : undefined
              }
            >
              全体の期限超過 {stats.overdue_count}件
            </span>
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          タスクの閲覧権限がありません
        </p>
      )}
    </li>
  );
}
