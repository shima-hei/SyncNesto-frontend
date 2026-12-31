import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCalendarDate } from "@/features/home/lib/home-display";
import { cn } from "@/lib/utils";

import type { useMyWork } from "../../hooks/use-my-work";
import type { WorkActions } from "../../hooks/use-work-actions";
import { daysUntil, groupWork, type WorkItem } from "../../lib/my-work";
import { toWorkItem } from "../../lib/work-items";
import { KindBadge } from "../shared/kind-badge";

export function WorkListSection({
  query,
  actions,
  isFiltered,
  onPageChange,
}: {
  query: ReturnType<typeof useMyWork>;
  actions: WorkActions;
  isFiltered: boolean;
  onPageChange: (page: number) => void;
}) {
  const { data } = query;
  if (query.isPending) return <Skeleton className="h-96 w-full" />;
  if (!data)
    return (
      <DataLoadError
        resourceName="自分の作業"
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  if (data.total === 0)
    return (
      <EmptyState
        message={
          isFiltered
            ? "条件に合う作業はありません。"
            : "対応が必要な作業はありません。"
        }
        className="py-4"
      />
    );
  return (
    <div className="flex flex-col gap-3">
      <Card className="@container/work gap-0 py-0">
        <CardContent className="px-0">
          {groupWork(data.items.map(toWorkItem), data.today).map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h2
                className={cn(
                  "flex items-center gap-1.5 border-b bg-muted/60 px-4 py-2 text-sm font-semibold",
                  group.id === "overdue" && "text-[var(--status-warning-fg)]",
                )}
              >
                {group.id === "overdue" ? (
                  <AlertTriangleIcon aria-hidden className="size-4" />
                ) : null}
                {group.label}
                {group.id === "today"
                  ? ` ${formatCalendarDate(data.today, true)}`
                  : ""}
                <span className="font-normal text-muted-foreground tabular-nums">
                  {data.group_counts[group.id]}件
                </span>
              </h2>
              <ul>
                {group.items.map((item) => (
                  <WorkRow
                    key={item.key}
                    item={item}
                    today={data.today}
                    actions={actions}
                  />
                ))}
              </ul>
            </section>
          ))}
        </CardContent>
      </Card>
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

function WorkRow({
  item,
  today,
  actions,
}: {
  item: WorkItem;
  today: string;
  actions: WorkActions;
}) {
  const overdue = item.dueDate !== null && daysUntil(item.dueDate, today) < 0;
  const pending = actions.pendingKeys.includes(item.key);
  return (
    <li className="relative grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 text-sm hover:bg-muted/50 @min-[52rem]/work:min-h-12 @min-[52rem]/work:grid-cols-[1.25rem_6.5rem_minmax(0,1fr)_11rem_11rem_5rem_5.5rem]">
      <span className="relative z-10 row-span-3 flex self-start pt-0.5 @min-[52rem]/work:row-span-1 @min-[52rem]/work:self-center @min-[52rem]/work:pt-0">
        {item.editable ? (
          <Checkbox
            checked={pending}
            disabled={pending}
            aria-label={`「${item.title}」を完了にする`}
            onCheckedChange={() => void actions.complete(item)}
          />
        ) : null}
      </span>
      <span className="col-start-2">
        <KindBadge>{item.kindLabel}</KindBadge>
      </span>
      <Link
        href={item.href}
        className="col-span-2 col-start-2 row-start-2 rounded-sm font-medium wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset @min-[52rem]/work:col-span-1 @min-[52rem]/work:col-start-3 @min-[52rem]/work:row-start-1"
      >
        {item.code ? (
          <span className="mr-2 font-normal text-muted-foreground tabular-nums">
            {item.code}
          </span>
        ) : null}
        {item.title}
      </Link>
      <span className="col-span-2 col-start-2 row-start-3 min-w-0 text-xs text-muted-foreground wrap-anywhere @min-[52rem]/work:col-span-1 @min-[52rem]/work:col-start-4 @min-[52rem]/work:row-start-1 @min-[52rem]/work:text-sm">
        {item.projectName}
        <span className="@min-[52rem]/work:hidden">
          {item.waitingLabel || item.statusLabel
            ? `・${item.waitingLabel ?? item.statusLabel}`
            : ""}
        </span>
      </span>
      <span className="hidden min-w-0 text-muted-foreground wrap-anywhere @min-[52rem]/work:col-start-5 @min-[52rem]/work:block">
        {item.waitingLabel ?? item.statusLabel}
      </span>
      <span
        className={cn(
          "col-start-3 row-start-1 text-right text-xs tabular-nums @min-[52rem]/work:col-start-6 @min-[52rem]/work:text-left @min-[52rem]/work:text-sm",
          overdue ? "text-[var(--status-warning-fg)]" : "text-muted-foreground",
        )}
      >
        {item.dueDate ? (
          <time dateTime={item.dueDate}>
            {formatCalendarDate(item.dueDate, true)}
          </time>
        ) : (
          "期限なし"
        )}
      </span>
      {item.editable ? null : (
        <span className="relative z-10 col-start-2 mt-1 @min-[52rem]/work:col-start-7 @min-[52rem]/work:mt-0">
          <Button asChild variant="outline" size="sm">
            <Link
              href={item.href}
              aria-label={`${item.actionLabel}：${item.title}`}
            >
              {item.actionLabel}
            </Link>
          </Button>
        </span>
      )}
    </li>
  );
}
