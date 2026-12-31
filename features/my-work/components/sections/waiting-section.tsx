import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCalendarDate } from "@/features/home/lib/home-display";
import { cn } from "@/lib/utils";

import type { useWaiting } from "../../hooks/use-my-work";
import { daysUntil } from "../../lib/my-work";
import { toWaitingItem, type WaitingItem } from "../../lib/work-items";
import { KindBadge } from "../shared/kind-badge";

export function WaitingSection({
  query,
  onPageChange,
}: {
  query: ReturnType<typeof useWaiting>;
  onPageChange: (page: number) => void;
}) {
  const { data } = query;
  if (query.isPending) return <Skeleton className="h-64 w-full" />;
  if (!data)
    return (
      <DataLoadError
        resourceName="相手待ち"
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        自分が出した質問・回答とレビュー・承認の依頼のうち、相手の対応を待っているものです。質問への回答は、届くと「一覧」に移ります。
      </p>
      {data.items.length === 0 ? (
        <EmptyState
          message="相手の対応を待っているものはありません。"
          className="py-4"
        />
      ) : (
        <Card className="@container/waiting gap-0 py-0">
          <CardContent className="px-0">
            <ul className="divide-y">
              {data.items.map(toWaitingItem).map((item) => (
                <WaitingRow key={item.key} item={item} today={data.today} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {data.total > data.page_size ? (
        <DataPagination
          page={data.page}
          pageSize={data.page_size}
          total={data.total}
          currentCount={data.items.length}
          isFetching={query.isFetching}
          onPageChange={onPageChange}
        />
      ) : null}
    </div>
  );
}

function WaitingRow({ item, today }: { item: WaitingItem; today: string }) {
  const overdue = item.dueDate !== null && daysUntil(item.dueDate, today) < 0;
  return (
    <li className="relative flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/50 @min-[52rem]/waiting:grid @min-[52rem]/waiting:min-h-12 @min-[52rem]/waiting:grid-cols-[6.5rem_minmax(0,1fr)_11rem_12rem_6rem_5rem]">
      <span>
        <KindBadge>{item.kindLabel}</KindBadge>
      </span>
      <Link
        href={item.href}
        className="basis-full rounded-sm font-medium wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
      >
        {item.code ? (
          <span className="mr-2 font-normal text-muted-foreground tabular-nums">
            {item.code}
          </span>
        ) : null}
        {item.title}
      </Link>
      <span className="min-w-0 text-muted-foreground wrap-anywhere">
        {item.projectName}
      </span>
      <span className="min-w-0 wrap-anywhere">{item.waitingLabel}</span>
      <span
        className={cn(
          "flex items-center gap-1 tabular-nums",
          overdue ? "text-[var(--status-warning-fg)]" : "text-muted-foreground",
        )}
      >
        {overdue ? (
          <AlertTriangleIcon aria-label="期限超過" className="size-4" />
        ) : null}
        {item.dueDate ? (
          <time dateTime={item.dueDate}>
            {formatCalendarDate(item.dueDate, true)}
          </time>
        ) : (
          "期限なし"
        )}
      </span>
      <span className="text-muted-foreground tabular-nums">
        {item.waitingDays === 0 ? "今日から" : `${item.waitingDays}日経過`}
      </span>
    </li>
  );
}
