"use client";

import { useState } from "react";
import { ListFilterIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Popover as RadixPopover } from "radix-ui";
import type {
  CollectionRead,
  ScreenListMember,
} from "@/lib/api/generated/model";
import { statusLabels } from "../../lib/specification";
import { screenKinds } from "../../lib/workspace";

type FilterValues = {
  screenKind: string;
  status: string;
  assignee: string;
  group: string;
  unclassified: boolean;
};

const initial: FilterValues = {
  screenKind: "",
  status: "",
  assignee: "",
  group: "",
  unclassified: false,
};

export function ScreenListFilters({
  value,
  count,
  groups,
  owners,
  onApply,
}: {
  value: FilterValues;
  count: number;
  groups: CollectionRead[];
  owners: Pick<ScreenListMember, "id" | "name">[];
  onApply: (value: FilterValues) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const choices = [
    {
      key: "screenKind",
      title: "画面種別",
      values: Object.entries(screenKinds),
    },
    {
      key: "assignee",
      title: "担当者",
      values: [
        ["0", "未割り当て"],
        ...owners.map((member) => [String(member.id), member.name]),
      ],
    },
    {
      key: "status",
      title: "レビュー・承認状態",
      values: Object.entries(statusLabels),
    },
    {
      key: "group",
      title: "機能グループ",
      values: groups.map((group) => [group.id, group.name]),
    },
  ] as const;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(value);
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant={count ? "secondary" : "outline"} size="sm">
          <ListFilterIcon /> フィルタ{count > 0 && `（${count}）`}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="フィルタ"
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(18rem,85vw)] gap-2 overflow-auto p-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">フィルタ</h3>
          <RadixPopover.Close asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="フィルタを閉じる"
            >
              <XIcon />
            </Button>
          </RadixPopover.Close>
        </div>
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (onApply(draft)) setOpen(false);
          }}
        >
          {choices.map(({ key, title, values }) => (
            <label key={key} className="grid gap-1 text-xs">
              {title}
              <select
                value={draft[key]}
                className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.target.value })
                }
              >
                <option value="">すべて</option>
                {values.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.unclassified}
              onChange={(event) =>
                setDraft({ ...draft, unclassified: event.target.checked })
              }
            />
            未分類のみ
          </label>
          <div className="flex justify-between border-t pt-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDraft(initial)}
            >
              すべて解除
            </Button>
            <Button type="submit" size="sm">
              適用
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
