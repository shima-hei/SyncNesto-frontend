"use client";

import { useMemo, useState } from "react";
import {
  CalendarClockIcon,
  DiamondIcon,
  PalmtreeIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toCalendarDateInput } from "@/lib/format/date";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type {
  CalendarEventInput,
  CalendarEventRead,
  MilestoneRead,
} from "@/lib/api/generated/model";
import {
  createEventProjectsProjectIdGanttEventsPost,
  deleteEventProjectsProjectIdGanttEventsEventIdDelete,
  getListEventsProjectsProjectIdGanttEventsGetQueryKey,
  updateEventProjectsProjectIdGanttEventsEventIdPut,
} from "@/lib/api/generated/project-schedule/project-schedule";
import {
  getDateColumnStyle,
  getGanttPeriodHeaders,
  getInclusiveDays,
  type DateRange,
  type GanttDisplayUnit,
} from "../../lib/gantt-timeline";

export const calendarKinds: Record<CalendarEventInput["kind"], string> = {
  regular: "定例",
  meeting: "会議",
  leave: "休暇",
  holiday: "祝日・非稼働",
};

export type CalendarEditorTarget = { date: string; event?: CalendarEventRead };

const eventIcons = {
  regular: CalendarClockIcon,
  meeting: UsersIcon,
  leave: PalmtreeIcon,
  holiday: SunIcon,
};
type CalendarKind = CalendarEventInput["kind"] | "milestone";
type CalendarEntry = {
  key: string;
  kind: CalendarKind;
  title: string;
  date: string;
} & ({ event: CalendarEventRead } | { milestone: MilestoneRead });

const calendarTypeOrder = [
  "regular",
  "meeting",
  "leave",
  "holiday",
  "milestone",
] as const;
const calendarTypeLabel = { ...calendarKinds, milestone: "マイルストーン" };
const calendarTypeIcon = { ...eventIcons, milestone: DiamondIcon };

export function GanttCalendarBand({
  events,
  milestones,
  range,
  displayUnit,
  onEdit,
  onMilestoneSelect,
}: {
  events: readonly CalendarEventRead[];
  milestones: readonly MilestoneRead[];
  range: DateRange;
  displayUnit: GanttDisplayUnit;
  onEdit?: (target: CalendarEditorTarget) => void;
  onMilestoneSelect?: (milestone: MilestoneRead) => void;
}) {
  const [open, setOpen] = useState<string>();
  const totalDays = getInclusiveDays(range);
  const buckets = useMemo(() => {
    const start = toCalendarDateInput(range.start);
    const end = toCalendarDateInput(range.end);
    const periods = new Map<
      string,
      { start: string; end: string; width: number }
    >();
    if (displayUnit !== "day") {
      let offset = 0;
      for (const { key, days } of getGanttPeriodHeaders(range, displayUnit)) {
        const first = new Date(range.start);
        first.setUTCDate(first.getUTCDate() + offset);
        const last = new Date(first);
        last.setUTCDate(last.getUTCDate() + days - 1);
        periods.set(key, {
          start: toCalendarDateInput(first),
          end: toCalendarDateInput(last),
          width: days,
        });
        offset += days;
      }
    }

    const grouped = new Map<
      string,
      {
        start: string;
        end: string;
        width: number;
        entries: Map<string, CalendarEntry>;
      }
    >();
    const add = (entry: CalendarEntry) => {
      if (entry.date < start || entry.date > end) return;
      const anchor = new Date(entry.date);
      if (displayUnit === "week")
        anchor.setUTCDate(anchor.getUTCDate() - anchor.getUTCDay());
      if (displayUnit === "month" || displayUnit === "quarter")
        anchor.setUTCDate(1);
      if (displayUnit === "quarter")
        anchor.setUTCMonth(Math.floor(anchor.getUTCMonth() / 3) * 3);
      const key = toCalendarDateInput(anchor);
      let bucket = grouped.get(key);
      if (!bucket) {
        const period =
          displayUnit === "day"
            ? { start: entry.date, end: entry.date, width: 1 }
            : periods.get(key);
        if (!period) return;
        bucket = { ...period, entries: new Map() };
        grouped.set(key, bucket);
      }
      bucket.entries.set(entry.key, entry);
    };

    for (const event of events)
      add({
        key: "event:" + event.id,
        kind: event.kind,
        title: event.title,
        date: event.event_date,
        event,
      });
    for (const milestone of milestones)
      add({
        key: "milestone:" + milestone.id,
        kind: "milestone",
        title: milestone.title,
        date: milestone.target_date,
        milestone,
      });

    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, bucket]) => {
        const counts = new Map<CalendarKind, number>();
        const entries = [...bucket.entries.values()].sort(
          (a, b) =>
            calendarTypeOrder.indexOf(a.kind) -
              calendarTypeOrder.indexOf(b.kind) ||
            a.date.localeCompare(b.date) ||
            a.title.localeCompare(b.title, "ja"),
        );
        for (const { kind } of entries)
          counts.set(kind, (counts.get(kind) ?? 0) + 1);
        return { key, ...bucket, entries, counts };
      });
  }, [events, milestones, range, displayUnit]);

  if (!buckets.length) return null;
  return (
    <div
      className="relative h-4 border-t bg-background"
      aria-label="案件カレンダー・マイルストーン"
    >
      {buckets.map(({ key, start, end, width, entries, counts }) => {
        const label = start === end ? start : `${start}〜${end}`;
        const total = entries.length;
        const kinds = [...counts.keys()];
        const hasMilestone = counts.has("milestone");
        const summary = kinds
          .map((kind) => `${calendarTypeLabel[kind]} ${counts.get(kind)}件`)
          .join("・");
        const Icon = hasMilestone ? DiamondIcon : calendarTypeIcon[kinds[0]];
        const first = entries[0];
        return (
          <div
            key={key}
            data-gantt-event-bucket={start}
            className="@container/period absolute top-px min-w-0 px-px"
            style={{
              left: getDateColumnStyle(start, range).left,
              width: `${(width / totalDays) * 100}%`,
            }}
          >
            <Popover
              open={open === key}
              onOpenChange={(next) => setOpen(next ? key : undefined)}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title={`${label} · ${total === 1 ? first.title : summary}`}
                  aria-label={`${label}の予定・マイルストーン ${total}件を表示 · ${summary}`}
                  className="flex h-3.5 w-full min-w-0 items-center justify-center gap-px overflow-hidden rounded-sm bg-primary/10 px-px text-[10px] font-medium leading-none tabular-nums hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring @min-[4rem]/period:justify-start @min-[4rem]/period:gap-1 @min-[4rem]/period:px-1"
                >
                  {hasMilestone && (
                    <Icon className="size-2 shrink-0" aria-hidden />
                  )}
                  <span className="truncate @min-[4rem]/period:hidden">
                    {total}
                  </span>
                  <span className="hidden min-w-0 truncate @min-[4rem]/period:block">
                    {total === 1 ? first.title : summary}
                  </span>
                  {total > 1 && (
                    <span className="ms-auto hidden shrink-0 @min-[4rem]/period:inline">
                      {total}件
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-80 max-w-[calc(100vw-2rem)] space-y-2 p-3"
                aria-label={`${label}の全予定`}
              >
                <p className="text-xs font-medium">
                  {label}・{total}件
                </p>
                <ul className="max-h-64 overflow-y-auto">
                  {entries.map((entry) => {
                    const EntryIcon = calendarTypeIcon[entry.kind];
                    const select =
                      "milestone" in entry
                        ? onMilestoneSelect &&
                          (() => onMilestoneSelect(entry.milestone))
                        : onEdit &&
                          (() =>
                            onEdit({ date: entry.date, event: entry.event }));
                    const contents = (
                      <>
                        <EntryIcon className="size-3 shrink-0" aria-hidden />
                        <span className="min-w-0 break-words">
                          {entry.title}
                        </span>
                        <span className="ms-auto shrink-0 text-muted-foreground">
                          {calendarTypeLabel[entry.kind]}
                          {start !== end && ` · ${entry.date.slice(5)}`}
                        </span>
                      </>
                    );
                    const className =
                      "flex min-h-7 w-full items-center gap-1 rounded-sm px-1 text-left text-xs";
                    return (
                      <li key={entry.key}>
                        {select ? (
                          <button
                            type="button"
                            className={
                              className +
                              " hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                            }
                            onClick={() => {
                              setOpen(undefined);
                              select();
                            }}
                          >
                            {contents}
                          </button>
                        ) : (
                          <span className={className}>{contents}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {onEdit && start === end && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpen(undefined);
                      onEdit({ date: start });
                    }}
                  >
                    予定を追加
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>
        );
      })}
    </div>
  );
}

export function CalendarEventDialog({
  projectId,
  target,
  onClose,
}: {
  projectId: number;
  target: CalendarEditorTarget;
  onClose: () => void;
}) {
  const browserCache = useQueryClient();
  const [input, setInput] = useState<CalendarEventInput>({
    title: target.event?.title ?? "",
    event_date: target.date,
    kind: target.event?.kind ?? "meeting",
  });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const mutation = useMutation({
    mutationFn: async (remove: boolean) => {
      if (!target.event) {
        await createEventProjectsProjectIdGanttEventsPost(projectId, input);
      } else if (remove) {
        await deleteEventProjectsProjectIdGanttEventsEventIdDelete(
          projectId,
          target.event.id,
          { version: target.event.version },
        );
      } else {
        await updateEventProjectsProjectIdGanttEventsEventIdPut(
          projectId,
          target.event.id,
          { ...input, version: target.event.version },
        );
      }
    },
    onSuccess: async () => {
      await browserCache.invalidateQueries({
        queryKey:
          getListEventsProjectsProjectIdGanttEventsGetQueryKey(projectId),
      });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {target.event ? "カレンダー予定を編集" : "カレンダー予定を追加"}
          </DialogTitle>
          <DialogDescription>案件内で共有します。</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!mutation.isPending) mutation.mutate(false);
          }}
        >
          <label className="grid gap-1 text-sm">
            日付
            <Input
              type="date"
              required
              value={input.event_date}
              onChange={(event) =>
                setInput({ ...input, event_date: event.target.value })
              }
            />
          </label>
          <label className="grid gap-1 text-sm">
            種別
            <select
              className="h-8 rounded-md border bg-background px-2"
              aria-label="種別"
              value={input.kind}
              onChange={(event) =>
                setInput({
                  ...input,
                  kind: event.target.value as CalendarEventInput["kind"],
                })
              }
            >
              {Object.entries(calendarKinds).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            件名
            <Input
              required
              maxLength={160}
              value={input.title}
              onChange={(event) =>
                setInput({ ...input, title: event.target.value })
              }
            />
          </label>
          {mutation.error && (
            <p role="alert" className="text-sm text-destructive">
              {getApiErrorMessage(mutation.error)}
            </p>
          )}
          <DialogFooter>
            {target.event && (
              <Button
                type="button"
                variant={confirmRemove ? "destructive" : "outline"}
                disabled={mutation.isPending}
                onClick={() =>
                  confirmRemove ? mutation.mutate(true) : setConfirmRemove(true)
                }
              >
                {confirmRemove ? "予定の削除を確定" : "削除"}
              </Button>
            )}
            <Button
              type="submit"
              disabled={
                mutation.isPending || !input.title.trim() || !input.event_date
              }
            >
              {mutation.isPending ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
