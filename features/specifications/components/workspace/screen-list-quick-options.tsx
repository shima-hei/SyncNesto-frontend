"use client";

import { useState } from "react";
import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type {
  CollectionRead,
  ScreenListEdit,
  ScreenListMember,
} from "@/lib/api/generated/model";
import { screenKinds } from "../../lib/workspace";
import { ScreenGroupOptions, ScreenOwnerOptions } from "./screen-list-popovers";

export type QuickOptions = Pick<
  ScreenListEdit,
  "screen_kind" | "group_ids" | "assignee_id"
>;
export type QuickColumn = "screen_kind" | "groups" | "assignee";
type Props = {
  options: QuickOptions;
  groups: CollectionRead[];
  members: ScreenListMember[];
  memberStatus?: string;
  canAssign: boolean;
  disabled: boolean;
  onChange: (edit: QuickOptions) => void;
};

export function ScreenListQuickOption({
  column,
  options,
  groups,
  members,
  memberStatus,
  canAssign,
  disabled,
  onChange,
}: Props & { column: QuickColumn }) {
  const [open, setOpen] = useState(false);
  if (column === "screen_kind")
    return (
      <select
        aria-label="クイック登録の画面種別"
        title="指定しない場合は「その他」で登録"
        value={options.screen_kind ?? ""}
        disabled={disabled}
        className="h-7 w-full min-w-0 truncate rounded border bg-background px-1.5 text-xs"
        onChange={(event) =>
          onChange({
            screen_kind: (event.target.value ||
              undefined) as QuickOptions["screen_kind"],
          })
        }
      >
        <option value="">種別</option>
        {Object.entries(screenKinds).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    );
  if (column === "assignee" && !canAssign) return null;
  const isGroup = column === "groups";
  const assigned = groups.filter((group) =>
    options.group_ids?.includes(group.id),
  );
  const owner = members.find((member) => member.id === options.assignee_id);
  const label = isGroup
    ? assigned.map((group) => group.name).join("、")
    : owner?.name;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          title={label}
          aria-label={
            isGroup ? "クイック登録の機能グループ" : "クイック登録の担当者"
          }
          className="h-7 max-w-full justify-between gap-1 px-1.5 text-xs"
        >
          <span className="min-w-0 truncate">
            {label || (isGroup ? "グループ" : "担当者")}
          </span>
          <ChevronDownIcon className="shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(19rem,85vw)] overflow-auto p-0"
      >
        {isGroup ? (
          <ScreenGroupOptions
            groups={groups}
            initial={options.group_ids ?? []}
            saveLabel="選択を確定"
            onSave={(group_ids) => {
              onChange({ group_ids });
              setOpen(false);
            }}
          />
        ) : (
          <ScreenOwnerOptions
            options={members}
            selected={options.assignee_id ?? null}
            status={memberStatus}
            onSelect={(assignee_id) => {
              onChange({ assignee_id });
              setOpen(false);
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

export function ScreenListQuickOptions({
  columns,
  ...props
}: Props & { columns: QuickColumn[] }) {
  if (!columns.length) return null;
  const labels: Record<QuickColumn, string> = {
    screen_kind: "画面種別",
    groups: "機能グループ",
    assignee: "担当者",
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          title="追加オプション"
          aria-label="追加オプション"
          disabled={props.disabled}
        >
          <SlidersHorizontalIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="クイック登録の追加オプション">
        {columns.map((column) => (
          <div key={column} className="grid gap-1">
            <span className="text-xs text-muted-foreground">
              {labels[column]}
            </span>
            <ScreenListQuickOption {...props} column={column} />
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
