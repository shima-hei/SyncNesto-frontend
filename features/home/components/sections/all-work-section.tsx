"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  CircleIcon,
  FileCheckIcon,
  MessageCircleQuestionIcon,
} from "lucide-react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUrlTabState } from "@/hooks/use-url-tab-state";
import { cn } from "@/lib/utils";

import type { CompleteTodo } from "../../hooks/use-complete-todo";
import {
  HOME_WORK_LIMIT,
  useHomeQaTodo,
  useHomeRequirementWork,
} from "../../hooks/use-home";
import type { HomeWork } from "../../hooks/use-home-work";
import { formatCalendarDate } from "../../lib/home-display";
import {
  HOME_WORK_FILTERS,
  daysUntil,
  groupHomeWork,
  type HomeWorkFilter,
  type HomeWorkItem,
} from "../../lib/home-work";
import { qaTodoWorkItem, requirementWorkItem } from "../../lib/home-work-items";
import { CompletionError } from "../shared/completion-error";
import { WorkLoadNotice } from "../shared/work-load-notice";

const filterLabels: Record<HomeWorkFilter, string> = {
  all: "すべて",
  task: "タスク",
  todo: "ToDo",
  qa: "Q&A",
  review: "レビュー・承認",
};

export function AllWorkSection({
  work,
  timezone,
  canReview,
  completion,
}: {
  work: HomeWork;
  timezone: string;
  canReview: boolean;
  completion: CompleteTodo;
}) {
  const filters = HOME_WORK_FILTERS.filter(
    (value) => value !== "review" || canReview,
  );
  const [filter, setFilter] = useUrlTabState<HomeWorkFilter>({
    values: filters,
    defaultValue: "all",
    paramName: "work",
  });
  const [page, setPage] = useState(1);
  // 絞り込まないときはHOMEの取得結果と同じキーになり、追加の通信はしない。
  const qaTodo = useHomeQaTodo(
    timezone,
    filter === "todo" || filter === "qa" ? filter : undefined,
  );
  const review = useHomeRequirementWork(
    timezone,
    filter === "review" ? page : 1,
    canReview,
  );
  const total = work.counts[filter];
  const lastPage = Math.max(1, Math.ceil((total ?? 0) / HOME_WORK_LIMIT));
  if (total !== null && page > lastPage) setPage(lastPage);

  const filtered =
    filter === "todo" || filter === "qa"
      ? { query: qaTodo, items: qaTodo.data?.items.map(qaTodoWorkItem) }
      : filter === "review"
        ? { query: review, items: review.data?.items.map(requirementWorkItem) }
        : null;
  const items = filtered
    ? (filtered.items ?? [])
    : filter === "task"
      ? work.taskItems
      : work.items;
  const isLoading = filtered
    ? !filtered.items && !filtered.query.isError
    : !work.isReady;
  const failed =
    filter !== "all" &&
    !isLoading &&
    (total === null || filtered?.query.isError);

  return (
    <Card className="@container/work">
      <CardContent className="flex flex-col gap-4">
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={1}
          value={filter}
          onValueChange={setFilter}
          aria-label="種類で絞り込む"
          className="flex-wrap"
        >
          {filters.map((value) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
            >
              {filterLabels[value]}
              <span className="tabular-nums">{work.counts[value] ?? "—"}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {filter === "all" ? <WorkLoadNotice work={work} /> : null}
        <CompletionError completion={completion} />
        {failed ? (
          <DataLoadError
            resourceName={filterLabels[filter]}
            onRetry={() => {
              work.retry();
              if (filtered?.query.isError) void filtered.query.refetch();
            }}
            isRetrying={work.isRetrying || filtered?.query.isFetching}
          />
        ) : null}
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : work.today && items.length > 0 ? (
          <>
            {groupHomeWork(items, work.today).map((group) => (
              <section key={group.id} aria-label={group.label}>
                <h2
                  className={cn(
                    "border-b pb-1.5 text-sm font-semibold",
                    group.id === "overdue" && "text-[var(--status-warning-fg)]",
                  )}
                >
                  {group.label}
                </h2>
                <ul className="divide-y">
                  {group.items.map((item) => (
                    <WorkRow
                      key={item.key}
                      item={item}
                      today={work.today!}
                      completion={completion}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {filter === "review" &&
            total !== null &&
            total > HOME_WORK_LIMIT ? (
              <DataPagination
                page={page}
                pageSize={HOME_WORK_LIMIT}
                total={total}
                currentCount={items.length}
                isFetching={review.isFetching}
                onPageChange={setPage}
              />
            ) : total !== null && total > items.length ? (
              <p className="text-xs text-muted-foreground">
                全{total}件のうち、期限の近い{items.length}
                件を表示しています。
                {filter === "all"
                  ? "種類で絞ると、その種類の10件まで見られます。"
                  : ""}
              </p>
            ) : null}
          </>
        ) : !failed && (work.missing.length === 0 || filter !== "all") ? (
          <EmptyState
            message={
              filter === "all"
                ? "対応が必要な作業はありません。"
                : `対応が必要な${filterLabels[filter]}はありません。`
            }
            className="py-4"
          />
        ) : null}
        {(filter === "all" || filter === "todo") && work.hiddenTodoCount > 0 ? (
          <p className="text-xs text-muted-foreground">
            このほかに、期限が8日以上先か未設定のToDoが{work.hiddenTodoCount}
            件あります。各案件のToDoで確認できます。
          </p>
        ) : null}
        {filter === "all" || filter === "task" ? (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2.5 h-auto min-h-7 max-w-full self-start text-left whitespace-normal"
          >
            <Link href="/projects/joined">案件別のタスクを見る</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

const kindIcons = {
  task: CircleIcon,
  todo: CircleIcon,
  qa: MessageCircleQuestionIcon,
  review: FileCheckIcon,
};

function WorkRow({
  item,
  today,
  completion,
}: {
  item: HomeWorkItem;
  today: string;
  completion: CompleteTodo;
}) {
  const overdue = item.dueDate !== null && daysUntil(item.dueDate, today) < 0;
  const pending = completion.pendingKeys.includes(item.key);
  const Icon = overdue ? AlertTriangleIcon : kindIcons[item.kind];
  return (
    <li className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-3 text-sm hover:bg-muted/50 @min-[16rem]/work:grid-cols-[1.25rem_minmax(0,1fr)_auto] @min-[44rem]/work:grid-cols-[1.25rem_4.5rem_minmax(0,1fr)_10rem_5rem_5rem]">
      <span className="relative z-10 row-span-5 self-start pt-0.5 @min-[16rem]/work:row-span-3 @min-[44rem]/work:row-span-1">
        {item.completable ? (
          <Checkbox
            checked={pending}
            disabled={pending}
            aria-label={`「${item.title}」を完了にする`}
            onCheckedChange={() => void completion.complete(item)}
          />
        ) : (
          <Icon
            aria-hidden
            className={cn(
              "size-4",
              overdue
                ? "text-[var(--status-warning-fg)]"
                : "text-muted-foreground",
            )}
          />
        )}
      </span>
      <span className="col-start-2 text-xs text-muted-foreground @min-[44rem]/work:text-sm">
        {item.kindLabel}
      </span>
      <Link
        href={item.href}
        className="col-start-2 row-start-2 rounded-sm @min-[16rem]/work:col-end-4 font-medium wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-sm focus-visible:after:ring-3 focus-visible:after:ring-ring/50 @min-[44rem]/work:col-start-3 @min-[44rem]/work:col-end-4 @min-[44rem]/work:row-start-1"
      >
        {item.code ? (
          <span className="mr-2 font-normal text-muted-foreground tabular-nums">
            {item.code}
          </span>
        ) : null}
        {item.title}
      </Link>
      <span className="col-start-2 min-w-0 text-xs text-muted-foreground wrap-anywhere @min-[16rem]/work:col-start-3 @min-[16rem]/work:row-start-1 @min-[16rem]/work:text-right @min-[44rem]/work:col-start-4 @min-[44rem]/work:text-left @min-[44rem]/work:text-sm">
        {item.projectName}
      </span>
      <span
        className={cn(
          "col-start-2 text-xs tabular-nums @min-[44rem]/work:col-start-5 @min-[44rem]/work:text-sm",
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
      <span className="col-start-2 text-xs text-muted-foreground @min-[16rem]/work:col-start-3 @min-[16rem]/work:text-right @min-[44rem]/work:col-start-6 @min-[44rem]/work:text-left @min-[44rem]/work:text-sm">
        {item.statusLabel}
      </span>
    </li>
  );
}
