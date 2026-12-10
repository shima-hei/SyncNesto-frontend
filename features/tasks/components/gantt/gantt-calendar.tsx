"use client";

import { useState } from "react";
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
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type {
  CalendarEventInput,
  CalendarEventRead,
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

export function GanttCalendarBand({
  events,
  range,
  onEdit,
}: {
  events: CalendarEventRead[];
  range: DateRange;
  onEdit?: (target: CalendarEditorTarget) => void;
}) {
  const groups = new Map<string, CalendarEventRead[]>();
  for (const item of events) {
    const group = groups.get(item.event_date) ?? [];
    group.push(item);
    groups.set(item.event_date, group);
  }
  const days = [...groups.keys()].sort();
  const percent = 100 / getInclusiveDays(range);
  const lanes = Math.min(
    3,
    Math.max(1, ...Array.from(groups.values(), (items) => items.length)),
  );
  return (
    <div
      className="relative border-t bg-background/60"
      aria-label="案件カレンダー"
      style={{ height: lanes * 22 + 2 }}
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
            className="absolute top-0.5 grid min-w-0 gap-0.5"
            style={{
              left: style.left,
              width: `${percent * distance}%`,
              maxWidth: "9rem",
            }}
          >
            {group.slice(0, group.length > 3 ? 2 : 3).map((event) => {
              const label = `${calendarKinds[event.kind]} / ${event.title} / ${date}`;
              return (
                <button
                  key={event.id}
                  type="button"
                  disabled={!onEdit}
                  className="h-5 truncate rounded-sm border-l-2 border-primary/50 bg-primary/10 px-1 text-left text-[10px] text-primary hover:bg-accent"
                  aria-label={label}
                  title={label}
                  onClick={() => onEdit?.({ date, event })}
                >
                  {calendarKinds[event.kind]} {event.title}
                </button>
              );
            })}
            {group.length > 3 && (
              <details className="relative z-10 text-[10px]">
                <summary className="cursor-pointer truncate rounded-sm bg-muted px-0.5">
                  +{group.length - 2}
                </summary>
                <div className="absolute min-w-36 rounded-md border bg-popover p-1 shadow-md">
                  {group.slice(2).map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      disabled={!onEdit}
                      className="block w-full p-1 text-left hover:bg-accent"
                      onClick={() => onEdit?.({ date, event })}
                    >
                      {calendarKinds[event.kind]} {event.title}
                    </button>
                  ))}
                </div>
              </details>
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
