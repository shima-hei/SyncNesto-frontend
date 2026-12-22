import Link from "next/link";

import { StatusBadge } from "@/components/shared/display/status-badge";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { CompleteTodo } from "../../hooks/use-complete-todo";
import type { HomeWork } from "../../hooks/use-home-work";
import type { HomeWorkItem } from "../../lib/home-work";
import { CompletionError } from "../shared/completion-error";
import { DueLabel } from "../shared/due-label";
import { WorkLoadNotice } from "../shared/work-load-notice";

const FIRST_WORK_COUNT = 3;

export function FirstWorkSection({
  work,
  completion,
}: {
  work: HomeWork;
  completion: CompleteTodo;
}) {
  const items = work.items.slice(0, FIRST_WORK_COUNT);
  const total = work.counts.all;
  const urgent = work.dueCounts.overdue + (work.dueCounts.days[0]?.count ?? 0);
  const { today } = work;

  return (
    <Card className="h-full">
      <CardContent className="flex flex-col gap-2">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {work.isReady && items.length > 0 && urgent === 0
              ? "次に近い作業"
              : "まずやること"}
          </h2>
          {work.isReady && items.length > 0 && total !== items.length ? (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="ml-auto h-auto min-h-7 max-w-full shrink -mr-2.5 whitespace-normal"
            >
              <Link href="/?view=work">
                {total === null
                  ? "すべての作業を見る"
                  : `残り${total - items.length}件を見る`}
              </Link>
            </Button>
          ) : null}
        </div>
        {!work.isReady ? (
          <Skeleton className="h-52 w-full" />
        ) : (
          <>
            <WorkLoadNotice work={work} />
            <CompletionError completion={completion} />
            {today && items.length > 0 ? (
              <ol className="divide-y">
                {items.map((item, index) => (
                  <FirstWorkRow
                    key={item.key}
                    item={item}
                    index={index}
                    today={today}
                    completion={completion}
                  />
                ))}
              </ol>
            ) : work.missing.length === 0 ? (
              <EmptyState
                message="対応が必要な作業はありません。"
                className="py-4"
              />
            ) : null}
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
  completion,
}: {
  item: HomeWorkItem;
  index: number;
  today: string;
  completion: CompleteTodo;
}) {
  const pending = completion.pendingKeys.includes(item.key);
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
          {item.completable ? (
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
        {item.completable ? (
          <Button
            type="button"
            variant={variant}
            disabled={pending}
            aria-label={`${item.actionLabel}：${item.title}`}
            onClick={() => void completion.complete(item)}
          >
            {pending ? "保存中…" : item.actionLabel}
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
