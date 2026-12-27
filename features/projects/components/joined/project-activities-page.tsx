"use client";

import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { formatDateTime } from "@/lib/format/date";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import Link from "next/link";
import type { ProjectActivity } from "@/lib/api/generated/model";
import {
  useActivityTargets,
  activityDestination,
} from "../../hooks/use-activity-targets";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getListProjectActivitiesProjectsProjectIdActivitiesGetQueryKey,
  useListProjectActivitiesProjectsProjectIdActivitiesGet,
} from "@/lib/api/generated/projects/projects";

import { activityDescription } from "../../lib/project-overview-links";

const PAGE_SIZE = 20;

function ActivityLink({
  projectId,
  item,
  targets,
}: {
  projectId: number;
  item: ProjectActivity;
  targets: ReturnType<typeof useActivityTargets>;
}) {
  const title =
    item.title === item.code ? item.code : item.code + " " + item.title;
  const { href, fallback } = activityDestination(projectId, item, targets);
  if (!href) {
    return (
      <span aria-busy="true" className="w-full">
        {title}
      </span>
    );
  }
  return (
    <Link
      href={href}
      prefetch={false}
      className="w-full rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {title}
      {fallback && "（定義書を開く）"}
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

  const targets = useActivityTargets(
    projectId,
    query.data?.items ?? [],
    query.isSuccess,
  );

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
                      targets={targets}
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
