"use client";

import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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

export type ScreenDraftValues = {
  title: string;
  route: string;
  summary: string;
  screen_kind: NonNullable<ScreenListEdit["screen_kind"]>;
  group_ids: string[];
  assignee_id: number | null;
};
export function screenDraftEdit(values: ScreenDraftValues): ScreenListEdit {
  return {
    title: values.title.trim(),
    group_ids: values.group_ids,
    assignee_id: values.assignee_id,
    draft: {
      summary: values.summary.trim(),
      content: {
        type: "screen",
        screen_kind: values.screen_kind,
        route: values.route.trim(),
      },
    },
  };
}

export function ScreenDraftFields({
  values,
  onChange,
  groups,
  members,
  duplicate = false,
  busy = false,
  memberStatus,
}: {
  values: ScreenDraftValues;
  onChange: (changes: Partial<ScreenDraftValues>) => void;
  groups: CollectionRead[];
  members: ScreenListMember[];
  duplicate?: boolean;
  busy?: boolean;
  memberStatus?: string;
}) {
  const [groupOpen, setGroupOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const groupLabel = groups
    .filter((group) => values.group_ids.includes(group.id))
    .map((group) => group.name)
    .join("、");
  const owner = members.find((member) => member.id === values.assignee_id);
  return (
    <fieldset
      disabled={busy}
      className="flex min-w-0 flex-col gap-4 text-sm [&_label]:flex [&_label]:min-w-0 [&_label]:flex-col [&_label]:gap-1.5"
    >
      <label>
        {duplicate ? "新しい画面名" : "画面名"}{" "}
        <span className="sr-only">必須</span>
        <Input
          autoFocus
          required
          maxLength={200}
          value={values.title}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </label>
      {!duplicate && (
        <label>
          画面種別
          <select
            className="h-8 w-full rounded-md border bg-background px-2"
            value={values.screen_kind}
            onChange={(event) =>
              onChange({
                screen_kind: event.target
                  .value as ScreenDraftValues["screen_kind"],
              })
            }
          >
            {Object.entries(screenKinds)
              .filter(([key]) => key !== "layout")
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="flex min-w-0 flex-col gap-1.5">
        <span>機能グループ</span>
        <Popover open={groupOpen} onOpenChange={setGroupOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              aria-label="機能グループ"
              variant="outline"
              className="justify-between"
            >
              <span className="truncate">{groupLabel || "未分類"}</span>
              <ChevronDownIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="max-h-(--radix-popover-content-available-height) w-[min(320px,90vw)] overflow-auto p-1"
          >
            <ScreenGroupOptions
              groups={groups}
              initial={values.group_ids}
              saveLabel="選択を反映"
              onSave={(group_ids) => {
                onChange({ group_ids });
                setGroupOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
      <label>
        URL・識別子
        <Input
          maxLength={1000}
          value={values.route}
          onChange={(event) => onChange({ route: event.target.value })}
        />
      </label>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span>担当者</span>
        <Popover open={ownerOpen} onOpenChange={setOwnerOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              aria-label="担当者"
              variant="outline"
              className="justify-between"
            >
              <span className="truncate">{owner?.name ?? "未割り当て"}</span>
              <ChevronDownIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="max-h-(--radix-popover-content-available-height) w-[min(320px,90vw)] overflow-auto p-1"
          >
            <ScreenOwnerOptions
              options={members}
              selected={values.assignee_id}
              status={memberStatus}
              onSelect={(assignee_id) => {
                onChange({ assignee_id });
                setOwnerOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
      {!duplicate && (
        <label>
          目的
          <Textarea
            rows={4}
            maxLength={10000}
            value={values.summary}
            onChange={(event) => onChange({ summary: event.target.value })}
          />
        </label>
      )}
    </fieldset>
  );
}
