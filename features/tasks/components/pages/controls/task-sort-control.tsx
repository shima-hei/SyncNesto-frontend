"use client";

import { ArrowDownUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  BOARD_ORDER_OPTION,
  SORT_OPTIONS,
} from "../../../constants/task-view-options";
import { TaskFilterSelect } from "./task-filter-select";

const sortFields = [
  {
    value: "updated",
    label: "更新日時",
    ascending: "updated_asc",
    descending: "updated_desc",
  },
  {
    value: "code",
    label: "タスクコード",
    ascending: "code_asc",
    descending: "code_desc",
  },
  {
    value: "due_date",
    label: "終了予定日",
    ascending: "due_date_asc",
    descending: "due_date_desc",
  },
  { value: "progress", label: "進捗率", descending: "progress_desc" },
  {
    value: "board",
    label: BOARD_ORDER_OPTION.label,
    manual: BOARD_ORDER_OPTION.value,
  },
] as const;

export function TaskSortControl({
  sort,
  board,
  onSortChange,
}: {
  sort: string;
  board: boolean;
  onSortChange: (value: string) => void;
}) {
  const fields = board ? sortFields : sortFields.slice(0, -1);
  const field =
    fields.find((option) =>
      "manual" in option
        ? option.manual === sort
        : option.descending === sort ||
          ("ascending" in option && option.ascending === sort),
    ) ?? sortFields[0];
  const sortLabel =
    SORT_OPTIONS.find((option) => option.value === sort)?.label ?? field.label;
  const ascending = "ascending" in field && field.ascending === sort;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label="並び順">
          <ArrowDownUpIcon data-icon="inline-start" />
          <span className="max-w-32 truncate">{sortLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="並び順">
        <TaskFilterSelect
          label="並べ替える項目"
          value={field.value}
          placeholder="項目を選択"
          options={fields}
          onValueChange={(value) => {
            const next = fields.find((option) => option.value === value);
            if (!next) return;
            if ("manual" in next) onSortChange(next.manual);
            else if (ascending && "ascending" in next)
              onSortChange(next.ascending);
            else onSortChange(next.descending);
          }}
        />
        {"ascending" in field && (
          <TaskFilterSelect
            label="方向"
            value={
              sort === field.ascending ? field.ascending : field.descending
            }
            placeholder="方向を選択"
            options={[
              { value: field.ascending, label: "昇順" },
              { value: field.descending, label: "降順" },
            ]}
            onValueChange={onSortChange}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
