"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import type { WorkActions } from "../../hooks/use-work-actions";
import type { WorkItem } from "../../lib/my-work";

export function DueDateButton({
  item,
  actions,
}: {
  item: WorkItem;
  actions: WorkActions;
}) {
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const pending = actions.pendingKeys.includes(item.key);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={pending}
          aria-label={`期限を決める：${item.title}`}
        >
          {pending ? "保存中…" : "期限を決める"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!dueDate) return;
            setOpen(false);
            void actions.setDueDate(item, dueDate);
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            期限
            <Input
              type="date"
              required
              min={item.startDate ?? undefined}
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </label>
          <Button type="submit" size="sm" disabled={!dueDate}>
            保存
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
