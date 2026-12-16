"use client";

import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { formatDateTime } from "@/lib/format/date";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ProjectActivity } from "@/lib/api/generated/model";
import { listRequirementChangeLogsProjectsProjectIdChangeLogsGet } from "@/lib/api/generated/requirements/requirements";
import {
  needsRequirementTarget,
  requirementTarget,
  requirementTargetRange,
  requirementTargets,
} from "../../lib/activity-requirements";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getListProjectActivitiesProjectsProjectIdActivitiesGetQueryKey,
  useListProjectActivitiesProjectsProjectIdActivitiesGet,
} from "@/lib/api/generated/projects/projects";

import {
  activityDescription,
  activityHref,
} from "../../lib/project-overview-links";

const PAGE_SIZE = 20;

function ActivityLink({
  projectId,
  item,
  targets,
}: {
  projectId: number;
  item: ProjectActivity;
  targets: ReturnType<typeof requirementTargets> | undefined;
}) {
  const title =
    item.title === item.code ? item.code : item.code + " " + item.title;
  const ambiguous = needsRequirementTarget(item);
  if (ambiguous && !targets) {
    return (
      <span aria-busy="true" className="w-full">
        {title}
      </span>
    );
  }
  const type =
    ambiguous && targets ? requirementTarget(item, targets) : undefined;
  const href = activityHref(projectId, item);
  return (
    <Link
      href={type === "requirement" ? href + "/items/" + item.target_id : href}
      prefetch={false}
      className="w-full rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {title}
      {ambiguous && !type && "（定義書を開く）"}
    </Link>
  );
}

export function ProjectActivitiesPage({ projectId }: { projectId: number }) {
  const [page, setPage] = useUrlFilterState("page", 1);
  const { tenant } = useTenant();
  const { user } = useAuth();
  const params = { page, page_size: PAGE_SIZE };
  const query = useListProjectActivitiesProjectsProjectIdActivitiesGet(
    projectId,
    params,
    {
      query: {
        retry: false,
        enabled: Boolean(user && tenant),
        queryKey: [
          ...getListProjectActivitiesProjectsProjectIdActivitiesGetQueryKey(
            projectId,
            params,
          ),
          tenant?.id,
          user?.id,
        ],
      },
    },
  );

  const range = requirementTargetRange(query.data?.items ?? []);
  const targets = useQuery({
    queryKey: [
      "activity-requirement-targets",
      tenant?.id,
      user?.id,
      projectId,
      range,
    ],
    enabled: Boolean(range && tenant && user && query.isSuccess),
    retry: false,
    queryFn: async ({ signal }) =>
      requirementTargets(
        await listRequirementChangeLogsProjectsProjectIdChangeLogsGet(
          projectId,
          range,
          { signal },
        ),
      ),
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="最近の動き"
        description="要件、タスク、テスト設計・実行の変更履歴"
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/projects/joined/${projectId}`}>概要へ戻る</Link>
          </Button>
        }
      />
      {query.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : query.error || !query.data ? (
        <DataLoadError
          error={query.error}
          resourceName="最近の動き"
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : (
        <>
          {query.data.items.length ? (
            <ol aria-label="案件の変更履歴" className="min-w-0 ps-1">
              {query.data.items.map((item, index) => (
                <ActivityTimelineItem
                  key={[
                    item.kind,
                    item.target_id,
                    item.occurred_at,
                    index,
                  ].join(":")}
                  actorLabel={item.actor_name ?? "システム"}
                  occurredAt={item.occurred_at}
                  timeLabel={formatDateTime(item.occurred_at)}
                  actionLabel={activityDescription(item)}
                  description={
                    <ActivityLink
                      projectId={projectId}
                      item={item}
                      targets={targets.isError ? [] : targets.data}
                    />
                  }
                />
              ))}
            </ol>
          ) : (
            <p className="border-y py-5 text-sm text-muted-foreground">
              {page > 1
                ? "このページに変更はありません。"
                : "最近の変更はありません。"}
            </p>
          )}
          <nav aria-label="最近の動きのページ">
            <DataPagination
              page={query.data.page}
              pageSize={query.data.page_size}
              hasMore={query.data.has_more}
              currentCount={query.data.items.length}
              isFetching={query.isFetching}
              onPageChange={setPage}
            />
          </nav>
        </>
      )}
    </div>
  );
}
