"use client";

import Link from "next/link";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCalendarDate,
  formatWeekday,
} from "@/features/home/lib/home-display";
import { cn } from "@/lib/utils";

import { useMyWork } from "../../hooks/use-my-work";
import type { WorkActions } from "../../hooks/use-work-actions";
import {
  PLAN_WEEKS,
  addDays,
  daysUntil,
  groupByProject,
  planSpan,
  startOfWeek,
  weekday,
  workHref,
  type WorkItem,
  type WorkState,
} from "../../lib/my-work";
import { toWorkItem } from "../../lib/work-items";
import { KindBadge } from "../shared/kind-badge";
import { DueDateButton } from "./due-date-button";

const PLAN_LIMIT = 100;
type PlannedItem = WorkItem & { dueDate: string };
const hasDueDate = (item: WorkItem): item is PlannedItem =>
  item.dueDate !== null;

export function PlanSection({
  state,
  today,
  filter,
  actions,
  onChange,
}: {
  state: WorkState;
  today: string;
  filter: {
    timezone: string;
    kind: WorkState["kind"];
    project_id: number | undefined;
  };
  actions: WorkActions;
  onChange: (values: Record<string, string | null>) => void;
}) {
  const start = state.start ?? startOfWeek(today);
  const days = state.weeks * 7;
  const end = addDays(start, days - 1);
  const query = useMyWork({
    ...filter,
    range_start: start,
    range_end: end,
    page_size: PLAN_LIMIT,
  });
  const overdue = useMyWork({
    ...filter,
    due: "overdue",
    page_size: PLAN_LIMIT,
  });
  const undated = useMyWork({ ...filter, due: "none", page_size: PLAN_LIMIT });
  const move = (offset: number) => {
    const next = addDays(start, offset);
    onChange({ start: next === startOfWeek(today) ? null : next });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange({ start: null })}
        >
          今日
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`前の${state.weeks}週間`}
          onClick={() => move(-days)}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`次の${state.weeks}週間`}
          onClick={() => move(days)}
        >
          <ChevronRightIcon />
        </Button>
        <p aria-live="polite" className="font-semibold tabular-nums">
          {start.slice(0, 4)}年{formatCalendarDate(start)}〜
          {end.slice(0, 4) === start.slice(0, 4) ? "" : `${end.slice(0, 4)}年`}
          {formatCalendarDate(end)}
        </p>
        <p className="ml-auto text-xs text-muted-foreground">
          帯は開始日から期限まで（濃い色は着手済み）、丸は期限だけの作業
        </p>
        <Select
          value={String(state.weeks)}
          onValueChange={(value) =>
            onChange({ weeks: value === "2" ? null : value })
          }
        >
          <SelectTrigger aria-label="表示する期間">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLAN_WEEKS.map((weeks) => (
              <SelectItem key={weeks} value={String(weeks)}>
                {weeks}週間
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {query.isPending ? (
        <Skeleton className="h-80 w-full" />
      ) : !query.data ? (
        <DataLoadError
          resourceName="予定"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : (
        <>
          <PlanTable
            items={query.data.items.map(toWorkItem).filter(hasDueDate)}
            start={start}
            days={days}
            today={today}
          />
          <MoreNotice
            total={query.data.total}
            shown={query.data.items.length}
            href={workHref({
              kind: state.kind ?? null,
              project: state.projectId,
            })}
          />
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <SideList
          title="期限超過"
          warning
          query={overdue}
          emptyMessage="期限を過ぎた作業はありません。"
          href={workHref({
            kind: state.kind ?? null,
            project: state.projectId,
          })}
          renderAction={(item) =>
            item.dueDate ? (
              <span className="shrink-0 text-[var(--status-warning-fg)] tabular-nums">
                {-daysUntil(item.dueDate, today)}日超過
              </span>
            ) : null
          }
        />
        <SideList
          title="期限なし"
          query={undated}
          emptyMessage="期限のない作業はありません。"
          href={workHref({
            kind: state.kind ?? null,
            project: state.projectId,
          })}
          renderAction={(item) =>
            item.editable ? (
              <DueDateButton item={item} actions={actions} />
            ) : null
          }
        />
      </div>
    </div>
  );
}

function MoreNotice({
  total,
  shown,
  href,
}: {
  total: number;
  shown: number;
  href: string;
}) {
  if (total <= shown) return null;
  return (
    <p className="text-sm text-muted-foreground">
      全{total}件のうち{shown}件を表示しています。
      <Link href={href} className="ml-1 underline underline-offset-4">
        一覧ですべて見る
      </Link>
    </p>
  );
}

function SideList({
  title,
  warning = false,
  query,
  emptyMessage,
  href,
  renderAction,
}: {
  title: string;
  warning?: boolean;
  query: ReturnType<typeof useMyWork>;
  emptyMessage: string;
  href: string;
  renderAction: (item: WorkItem) => React.ReactNode;
}) {
  const items = query.data?.items.map(toWorkItem) ?? [];
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <h2
          className={cn(
            "flex items-center gap-1.5 text-base font-semibold",
            warning && items.length > 0 && "text-[var(--status-warning-fg)]",
          )}
        >
          {warning && items.length > 0 ? (
            <AlertTriangleIcon aria-hidden className="size-4" />
          ) : null}
          {title}
          {query.data ? (
            <span className="tabular-nums">{query.data.total}件</span>
          ) : null}
        </h2>
        {query.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : !query.data ? (
          <DataLoadError
            resourceName={`${title}の作業`}
            error={query.error}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        ) : items.length === 0 ? (
          <EmptyState message={emptyMessage} />
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex min-h-10 items-center justify-between gap-3 py-1.5 text-sm"
              >
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <KindBadge>{item.kindLabel}</KindBadge>
                  <Link
                    href={item.href}
                    className="wrap-anywhere hover:underline focus-visible:underline"
                  >
                    {item.title}
                  </Link>
                </span>
                {renderAction(item)}
              </li>
            ))}
          </ul>
        )}
        {query.data ? (
          <MoreNotice
            total={query.data.total}
            shown={items.length}
            href={href}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

function PlanTable({
  items,
  start,
  days,
  today,
}: {
  items: PlannedItem[];
  start: string;
  days: number;
  today: string;
}) {
  const dates = Array.from({ length: days }, (_, index) =>
    addDays(start, index),
  );
  const compact = days > 14;
  const grid = {
    gridTemplateColumns: `repeat(${days}, minmax(${compact ? "2rem" : "2.875rem"}, 1fr))`,
  };
  const dayClass = (date: string) =>
    date === today
      ? "bg-[var(--status-info-bg)]"
      : [0, 6].includes(weekday(date))
        ? "bg-muted/60"
        : "";
  if (items.length === 0)
    return (
      <EmptyState
        message="この期間に予定のある作業はありません。"
        className="py-4"
      />
    );
  return (
    <div className="relative overflow-x-auto rounded-xl border bg-card">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          {formatCalendarDate(start, true)}から{days}日間の自分の作業
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-20 w-40 min-w-40 border-r border-b bg-card px-3 text-left text-xs font-medium text-muted-foreground sm:w-72 sm:min-w-72"
            >
              作業
            </th>
            <th scope="col" className="border-b p-0">
              <span className="sr-only">予定</span>
              <span aria-hidden className="grid" style={grid}>
                {dates.map((date, index) => (
                  <span
                    key={date}
                    className={cn(
                      "flex flex-col items-center border-l py-1.5 text-xs leading-5 font-normal text-muted-foreground tabular-nums first:border-l-0",
                      dayClass(date),
                      date === today &&
                        "font-semibold text-[var(--status-info-fg)]",
                    )}
                  >
                    <span>{formatWeekday(date)}</span>
                    <span>
                      {index === 0 || date.endsWith("-01")
                        ? formatCalendarDate(date)
                        : Number(date.slice(8))}
                    </span>
                  </span>
                ))}
              </span>
            </th>
          </tr>
        </thead>
        {groupByProject(items).map((project) => (
          <tbody key={project.id}>
            <tr>
              <th
                colSpan={2}
                scope="colgroup"
                className="border-b bg-muted/60 p-0 text-left"
              >
                <span className="sticky left-0 inline-block max-w-80 truncate px-3 py-1.5 align-top font-semibold">
                  {project.name}
                </span>
              </th>
            </tr>
            {project.items.map((item) => (
              <tr key={item.key} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-b bg-card px-3 text-left font-normal"
                >
                  <span className="flex h-9 w-34 items-center gap-2 sm:w-66">
                    <span className="hidden shrink-0 sm:inline-flex">
                      <KindBadge>{item.kindLabel}</KindBadge>
                    </span>
                    <Link
                      href={item.href}
                      title={item.title}
                      className="truncate hover:underline focus-visible:underline"
                    >
                      {item.title}
                    </Link>
                  </span>
                </th>
                <td className="border-b p-0">
                  <span className="grid h-9" style={grid}>
                    {dates.map((date, index) => (
                      <span
                        key={date}
                        aria-hidden
                        style={{ gridColumn: index + 1, gridRow: 1 }}
                        className={cn(
                          "border-l first:border-l-0",
                          dayClass(date),
                        )}
                      />
                    ))}
                    <PlanMark
                      item={item}
                      start={start}
                      days={days}
                      today={today}
                      compact={compact}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function PlanMark({
  item,
  start,
  days,
  today,
  compact,
}: {
  item: PlannedItem;
  start: string;
  days: number;
  today: string;
  compact: boolean;
}) {
  const span = planSpan(item, start, days);
  const overdue = daysUntil(item.dueDate, today) < 0;
  const due = formatCalendarDate(item.dueDate);
  const description = `${
    span.isBar && item.startDate
      ? `${formatCalendarDate(item.startDate)}から${due}まで`
      : `期限 ${due}`
  }${overdue ? "、期限超過" : ""}${item.isStarted ? "、着手済み" : ""}`;
  const style = {
    gridColumn: `${span.column} / ${span.endColumn}`,
    gridRow: 1,
  };
  if (!span.isBar)
    return (
      <span
        style={style}
        title={description}
        className="z-[1] flex items-center justify-center"
      >
        <span className="sr-only">{description}</span>
        <span
          aria-hidden
          className={cn(
            "rounded-full border bg-card text-xs",
            compact ? "size-3.5 border-2" : "px-1.5 py-0.5",
            overdue
              ? "border-[var(--status-warning-fg)] text-[var(--status-warning-fg)]"
              : "border-[var(--status-info-fg)] text-[var(--status-info-fg)]",
          )}
        >
          {compact ? null : overdue ? "超過" : "期限"}
        </span>
      </span>
    );
  return (
    <span
      style={style}
      title={description}
      className={cn(
        "z-[1] mx-0.5 my-1.5 flex min-w-0 items-center justify-between gap-1 overflow-hidden rounded-md border px-1.5 text-xs whitespace-nowrap",
        overdue
          ? "border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]"
          : item.isStarted
            ? "border-transparent bg-[var(--status-info-fg)] text-[var(--status-info-bg)]"
            : "border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]",
        span.continuesBefore && "rounded-l-none",
        span.continuesAfter && "rounded-r-none",
      )}
    >
      <span className="sr-only">{description}</span>
      {span.endColumn - span.column > 1 ? (
        <span aria-hidden className="truncate tabular-nums">
          〜{due}
        </span>
      ) : null}
      {span.continuesAfter ? (
        <ArrowRightIcon aria-hidden className="size-3 shrink-0" />
      ) : null}
    </span>
  );
}
