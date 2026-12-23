"use client";

import Link from "next/link";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNotifications } from "@/features/notifications/hooks/use-notifications";

import { NotificationList } from "./notification-list";

// unreadOnlyは新しい未読だけを短く出す（HOME用）。開いただけでは既読にしない。
export function NotificationSummary({
  projectId,
  title = "あなたへの通知",
  pageSize = 5,
  unreadOnly = false,
}: {
  projectId?: number;
  title?: string;
  pageSize?: number;
  unreadOnly?: boolean;
}) {
  const query = useNotifications({
    page: 1,
    page_size: pageSize,
    ...(unreadOnly ? { unread_only: true } : {}),
    project_id: projectId,
  });
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <Button variant="ghost" size="sm" asChild>
          <Link
            href={
              projectId
                ? `/notifications?project=${projectId}`
                : "/notifications"
            }
          >
            すべて見る
          </Link>
        </Button>
      </div>
      {query.isPending ? (
        <Skeleton className="h-28 w-full" />
      ) : query.isError ? (
        <DataLoadError
          error={query.error}
          resourceName="通知"
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : unreadOnly && query.data.items.length === 0 ? (
        <EmptyState message="新しい知らせはありません。" />
      ) : (
        <NotificationList
          items={query.data.items}
          compact
          showExcerpt={!unreadOnly}
        />
      )}
    </section>
  );
}
