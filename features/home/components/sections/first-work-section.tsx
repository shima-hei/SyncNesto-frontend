import Link from "next/link";

import { StatusBadge } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionError } from "@/features/my-work/components/shared/action-error";
import { DueLabel } from "@/features/my-work/components/shared/due-label";
import type { useMyWork } from "@/features/my-work/hooks/use-my-work";
import type { WorkActions } from "@/features/my-work/hooks/use-work-actions";
import type { WorkItem } from "@/features/my-work/lib/my-work";
import { toWorkItem } from "@/features/my-work/lib/work-items";
import { cn } from "@/lib/utils";

export function FirstWorkSection({
  query,
  actions,
}: {
  query: ReturnType<typeof useMyWork>;
  actions: WorkActions;
}) {
  const { data } = query;
  const items = data?.items.map(toWorkItem) ?? [];
  const urgent = data ? data.group_counts.overdue + data.group_counts.today : 0;

  return (
    <Card className="h-full">
      <CardContent className="flex flex-col gap-2">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {items.length > 0 && urgent === 0 ? "次に近い作業" : "まずやること"}
          </h2>
          {data ? (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="ml-auto h-auto min-h-7 max-w-full shrink -mr-2.5 whitespace-normal"
            >
              <Link href="/my-work">
                自分の作業をすべて見る（{data.total}件）
              </Link>
            </Button>
          ) : null}
        </div>
        {query.isPending ? (
          <Skeleton className="h-52 w-full" />
        ) : !data ? (
          <DataLoadError
            resourceName="自分の作業"
            error={query.error}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        ) : (
          <>
            <ActionError message={actions.error} />
            {items.length > 0 ? (
              <ol className="divide-y">
                {items.map((item, index) => (
                  <FirstWorkRow
                    key={item.key}
                    item={item}
                    index={index}
                    today={data.today}
                    actions={actions}
                  />
                ))}
              </ol>
            ) : (
              <EmptyState
                message="対応が必要な作業はありません。"
                className="py-4"
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function FirstWorkRow({
  item,
  index,
  today,
  actions,
}: {
  item: WorkItem;
  index: number;
  today: string;
  actions: WorkActions;
}) {
  const pending = actions.pendingKeys.includes(item.key);
  // ToDoは詳細画面がないため、その場で完了にする。
  const canComplete = item.kind === "todo" && item.editable !== null;
  const variant = index === 0 ? "default" : "outline";
  return (
    <li className="relative grid items-center @min-[16rem]/home:grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-2 py-4 has-[a[data-row-link]:hover]:bg-muted/50 @min-[40rem]/home:grid-cols-[1.75rem_minmax(0,1fr)_auto]">
      <span
        aria-hidden
        className={cn(
          "flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
          index === 0 ? "bg-primary text-primary-foreground" : "bg-muted",
        )}
      >
        {index + 1}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="line-clamp-2 text-base font-semibold wrap-anywhere @max-[16rem]/home:line-clamp-none">
          {canComplete ? (
            <Link
              href={item.href}
              className="hover:underline focus-visible:underline"
            >
              {item.title}
            </Link>
          ) : (
            item.title
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <DueLabel dueDate={item.dueDate} today={today} />
          {item.waitingLabel ? (
            <StatusBadge
              tone="info"
              className="h-auto max-w-full shrink whitespace-normal wrap-anywhere"
            >
              {item.waitingLabel}
            </StatusBadge>
          ) : null}
          <span className="min-w-0 wrap-anywhere">
            {item.kindLabel}・{item.projectName}
          </span>
        </div>
      </div>
      <div className="@min-[16rem]/home:col-start-2 @min-[40rem]/home:col-start-3">
        {canComplete ? (
          <Button
            type="button"
            variant={variant}
            disabled={pending}
            aria-label={`完了にする：${item.title}`}
            onClick={() => void actions.complete(item)}
          >
            {pending ? "保存中…" : "完了にする"}
          </Button>
        ) : (
          <Button asChild variant={variant}>
            <Link
              href={item.href}
              data-row-link
              aria-label={`${item.actionLabel}：${item.title}`}
              className="after:absolute after:inset-0"
            >
              {item.actionLabel}
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}
