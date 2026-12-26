import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { HomeWork } from "../../hooks/use-home-work";
import { formatCalendarDate, formatWeekday } from "../../lib/home-display";

const BAR_HEIGHT_REM = 5;

export function DueChartSection({ work }: { work: HomeWork }) {
  const { overdue, days, later_or_none: later } = work.dueCounts;
  const columns = [
    { key: "overdue", label: "超過", name: "期限超過", count: overdue },
    ...days.map((day, index) => ({
      key: day.date,
      label: index === 0 ? "今日" : formatWeekday(day.date),
      name:
        index === 0 ? "今日まで" : `${formatCalendarDate(day.date, true)}まで`,
      count: day.count,
    })),
  ];
  const max = Math.max(1, ...columns.map((column) => column.count));

  return (
    <Card className="h-full">
      <CardContent className="@container/due flex flex-col gap-3">
        <h2 className="flex min-h-7 items-center text-base font-semibold">
          今日と7日先までの期限
        </h2>
        {!work.isReady ? (
          <Skeleton className="h-32 w-full" />
        ) : work.missing.length > 0 ? (
          <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
            <p>
              {work.missing.join("、")}
              を読み込めないため、件数を表示できません。
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-foreground"
              disabled={work.isRetrying}
              onClick={work.retry}
            >
              {work.isRetrying ? "再試行中…" : "再試行"}
            </Button>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-1 @min-[8rem]/due:grid-cols-3 @min-[22rem]/due:grid-cols-9">
              {columns.map((column, index) => (
                <li
                  key={column.key}
                  title={`${column.name} ${column.count}件`}
                  className="flex min-w-0 flex-col text-center text-xs text-muted-foreground"
                >
                  <span className="sr-only">
                    {column.name} {column.count}件
                  </span>
                  <span
                    aria-hidden
                    className="flex h-28 flex-col items-center justify-end gap-1 border-b"
                  >
                    <span
                      className={cn(
                        "max-w-full tabular-nums [overflow-wrap:anywhere]",
                        column.count > 0 &&
                          "text-sm font-semibold text-foreground",
                      )}
                    >
                      {column.count}
                    </span>
                    {column.count > 0 ? (
                      <span
                        className={cn(
                          "w-4/5 max-w-6 rounded-t-sm",
                          index === 0
                            ? "bg-[var(--status-warning-chart)]"
                            : "bg-[var(--status-info-chart)]",
                        )}
                        style={{
                          height: `${Math.max(0.25, (column.count / max) * BAR_HEIGHT_REM)}rem`,
                        }}
                      />
                    ) : null}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "pt-1.5",
                      index === 1 && "font-semibold text-foreground",
                    )}
                  >
                    {column.label}
                  </span>
                </li>
              ))}
            </ul>
            {later > 0 ? (
              <p className="text-xs text-muted-foreground">
                ほかに、期限が先・期限なしの作業が{later}件
              </p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
