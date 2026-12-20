"use client";

import Link from "next/link";
import {
  AlertTriangleIcon,
  CircleCheckIcon,
  MessageCircleQuestionIcon,
} from "lucide-react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { QA_STATUS_LABELS, qaDetailHref } from "@/features/qa/lib/qa";
import { todoListHref } from "@/features/todos/lib/todo";
import type {
  HomeQaTodoItem,
  QaItemReadStatus,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import type { useHomeQaTodo } from "../../hooks/use-home";
import { formatCalendarDate, homeDueState } from "../../lib/home-display";

const itemHref = (item: HomeQaTodoItem) =>
  item.kind === "qa"
    ? qaDetailHref(item.project_id, item.id)
    : todoListHref(item.project_id);

// ToDo（担当・未完了・今日まで）とQ&A（回答待ちの回答者・確認待ちの質問者）を混ぜて期限順に出す（Q-07）。
export function TodayTodoQaSection({
  query,
}: {
  query: ReturnType<typeof useHomeQaTodo>;
}) {
  return (
    <section
      aria-labelledby="today-todo-qa-title"
      className="flex min-w-0 flex-col gap-3"
    >
      <h2 id="today-todo-qa-title" className="text-base font-semibold">
        今日やること（ToDo・Q&A）
      </h2>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <DataLoadError
          resourceName="自分のToDo・Q&A"
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : (
        <>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {(
              [
                ["今日までのToDo", query.data.summary.todo_due],
                ["未完了ToDo", query.data.summary.todo_open],
                ["回答待ち", query.data.summary.qa_awaiting_answer],
                ["確認待ち", query.data.summary.qa_awaiting_confirmation],
              ] as const
            ).map(([label, count]) => (
              <div key={label} className="flex items-baseline gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          {query.data.items.length ? (
            <div className="divide-y">
              {query.data.items.map((item) => {
                const due = homeDueState(item.due_date, query.data.today);
                const Icon = item.is_overdue
                  ? AlertTriangleIcon
                  : item.kind === "qa"
                    ? MessageCircleQuestionIcon
                    : CircleCheckIcon;
                return (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href={itemHref(item)}
                    className="flex items-start gap-3 rounded-sm px-1 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Icon
                      aria-hidden
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        item.is_overdue
                          ? "text-[var(--status-warning-fg)]"
                          : "text-muted-foreground",
                      )}
                    />
                    <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-1 text-sm @min-[48rem]/home:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)_7rem_6rem]">
                      <span
                        className="col-span-2 truncate text-xs text-muted-foreground @min-[48rem]/home:col-span-1 @min-[48rem]/home:text-sm"
                        title={item.project_name}
                      >
                        {item.project_name}
                      </span>
                      <span className="col-span-2 font-medium break-words @min-[48rem]/home:col-span-1">
                        {item.code ? (
                          <span className="mr-2 text-muted-foreground tabular-nums">
                            {item.code}
                          </span>
                        ) : null}
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          "text-xs @min-[48rem]/home:text-sm",
                          item.is_overdue
                            ? "text-[var(--status-warning-fg)]"
                            : "text-muted-foreground",
                        )}
                      >
                        {item.is_overdue
                          ? "期限超過 "
                          : due === "today"
                            ? "今日まで "
                            : ""}
                        {item.due_date ? (
                          <time dateTime={item.due_date}>
                            {formatCalendarDate(item.due_date)}
                          </time>
                        ) : (
                          "期限なし"
                        )}
                      </span>
                      <span className="text-right text-xs text-muted-foreground @min-[48rem]/home:text-left @min-[48rem]/home:text-sm">
                        {item.kind === "qa"
                          ? (QA_STATUS_LABELS[
                              item.status as QaItemReadStatus
                            ] ?? item.status)
                          : "ToDo"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              message="今日までのToDoや、回答・確認を待っているQ&Aはありません。"
              className="py-4"
            />
          )}
        </>
      )}
    </section>
  );
}
