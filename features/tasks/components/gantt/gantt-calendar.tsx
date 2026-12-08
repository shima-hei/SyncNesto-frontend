"use client";

import { useState } from "react";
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
  getInclusiveDays,
  type DateRange,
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
type CalendarEntry =
  | {
      key: string;
      label: string;
      title: string;
      icon: typeof DiamondIcon;
      event: CalendarEventRead;
    }
  | {
      key: string;
      label: string;
      title: string;
      icon: typeof DiamondIcon;
      milestone: MilestoneRead;
    };

export function GanttCalendarBand({
  events,
  milestones,
  range,
  onEdit,
  onMilestoneSelect,
}: {
  events: readonly CalendarEventRead[];
  milestones: readonly MilestoneRead[];
  range: DateRange;
  onEdit?: (target: CalendarEditorTarget) => void;
  onMilestoneSelect?: (milestone: MilestoneRead) => void;
}) {
  const groups = new Map<string, CalendarEntry[]>();
  const add = (date: string, entry: CalendarEntry) => {
    const group = groups.get(date) ?? [];
    group.push(entry);
    groups.set(date, group);
  };
  for (const item of events) {
    add(item.event_date, {
      key: `event:${item.id}`,
      label: calendarKinds[item.kind],
      title: item.title,
      icon: eventIcons[item.kind],
      event: item,
    });
  }
  for (const item of milestones) {
    add(item.target_date, {
      key: `milestone:${item.id}`,
      label: "マイルストーン",
      title: item.title,
      icon: DiamondIcon,
      milestone: item,
    });
  }
  if (!groups.size) return null;
  const days = [...groups.keys()].sort();
  const tracks = [...groups.values()].some((items) => items.length > 1) ? 2 : 1;
  const percent = 100 / getInclusiveDays(range);
  const item = (entry: CalendarEntry, date: string, compact: boolean) => {
    const { icon: Icon } = entry;
    const activate =
      "milestone" in entry
        ? onMilestoneSelect && (() => onMilestoneSelect(entry.milestone))
        : onEdit && (() => onEdit({ date, event: entry.event }));
    const title = `${entry.label} / ${entry.title} / ${date}`;
    const children = (
      <>
        <Icon className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{entry.title}</span>
      </>
    );
    const className = compact
      ? "flex h-3.5 w-full items-center gap-0.5 overflow-hidden rounded-sm bg-primary/10 px-0.5 text-left text-[10px] text-foreground"
      : "flex min-h-7 w-full items-center gap-1 rounded-sm px-1 text-left text-xs";
    return activate ? (
      <button
        key={entry.key}
        type="button"
        className={
          className +
          " hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        }
        title={title}
        aria-label={title}
        onClick={activate}
      >
        {children}
      </button>
    ) : (
      <span
        key={entry.key}
        className={className}
        title={title}
        aria-label={title}
      >
        {children}
      </span>
    );
  };
  return (
    <div
      className="relative border-t bg-background/60"
      aria-label="案件カレンダー・マイルストーン"
      style={{ height: tracks * 15 + 1 }}
    >
      {days.map((date, index) => {
        const group = groups.get(date) ?? [];
        const next = days[index + 1];
        const distance = next
          ? (new Date(next).getTime() - new Date(date).getTime()) / 86400000
          : 4;
        const style = getDateColumnStyle(date, range);
        return (
          <div
            key={date}
            className="absolute top-px grid min-w-0 gap-px"
            style={{
              left: style.left,
              width: `${percent * distance}%`,
              maxWidth: "9rem",
            }}
          >
            {group
              .slice(0, group.length > 2 ? 1 : 2)
              .map((entry) => item(entry, date, true))}
            {group.length > 2 && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${date}の予定・マイルストーン ${group.length}件を表示`}
                    className="h-3.5 truncate rounded-sm bg-muted px-0.5 text-left text-[10px] leading-none text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    +{group.length - 1}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="max-h-72 w-72 overflow-y-auto"
                  aria-label={`${date}の全予定`}
                >
                  <p className="text-xs font-medium">
                    {date}・{group.length}件
                  </p>
                  {group.map((entry) => item(entry, date, false))}
                </PopoverContent>
              </Popover>
            )}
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
