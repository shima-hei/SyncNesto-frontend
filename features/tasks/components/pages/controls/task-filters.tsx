"use client";

import { useId, useState, type ReactNode } from "react";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  GridFilterPopover,
  stagedGridFilter,
  type GridFilterCondition,
} from "@/components/shared/grids/grid-filter-popover";
import { TASK_PRIORITY_OPTIONS } from "../../../constants/task-options";
import {
  ALL_OVERDUE,
  ALL_PRIORITIES,
  ALL_TYPES,
  BOARD_ORDER_OPTION,
  SORT_OPTIONS,
} from "../../../constants/task-view-options";
import { TaskFilterSelect } from "./task-filter-select";
import { TaskStatusFilterControl } from "./task-status-filter";
import type { TaskStatusFilter } from "../../../lib/task-list-filters";
import { useTaskTypes } from "../../../hooks/use-task-types";

export function TaskFilters({
  searchInput,
  status,
  priority,
  taskType,
  overdue,
  tag,
  startDateFrom,
  dueDateTo,
  sort,
  board = false,
  onSearchInputChange,
  onSearch,
  onStatusChange,
  onPriorityChange,
  onTaskTypeChange,
  onTagChange,
  onDatesChange,
  onOverdueChange,
  onSortChange,
  extraConditions,
  count,
  toolbarAction,
}: {
  searchInput: string;
  status: TaskStatusFilter;
  priority: string;
  taskType: string;
  overdue: string;
  tag: string;
  startDateFrom: string;
  dueDateTo: string;
  sort: string;
  board?: boolean;
  onSearchInputChange: (value: string) => void;
  onSearch: () => void;
  onStatusChange: (value: TaskStatusFilter) => void;
  onPriorityChange: (value: string) => void;
  onTaskTypeChange: (value: string) => void;
  onTagChange: (value: string) => void;
  onDatesChange: (start: string, due: string) => void;
  onOverdueChange: (value: string) => void;
  onSortChange: (value: string) => void;
  extraConditions: GridFilterCondition[];
  count: number;
  toolbarAction?: ReactNode;
}) {
  const taskTypes = useTaskTypes();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <form
        className="flex min-w-0 max-w-md flex-1 basis-56 items-center gap-1"
        aria-label="キーワード検索"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
      >
        <Input
          aria-label="キーワード"
          className="h-8"
          value={searchInput}
          placeholder="コード・名称・説明で検索"
          onChange={(event) => onSearchInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.nativeEvent.isComposing || event.keyCode === 229)
            )
              event.preventDefault();
          }}
        />
        <Button
          type="submit"
          variant="outline"
          size="icon-sm"
          aria-label="検索"
          title="検索"
        >
          <SearchIcon />
        </Button>
      </form>
      <GridFilterPopover
        count={count}
        conditions={[
          stagedGridFilter(
            "ステータス",
            status,
            onStatusChange,
            (value, change) => (
              <TaskStatusFilterControl value={value} onChange={change} />
            ),
          ),
          ...extraConditions,
          stagedGridFilter(
            "優先度",
            priority,
            onPriorityChange,
            (value, change) => (
              <TaskFilterSelect
                label="優先度"
                value={value}
                placeholder="優先度を選択"
                allValue={ALL_PRIORITIES}
                allLabel="すべての優先度"
                options={TASK_PRIORITY_OPTIONS}
                onValueChange={change}
              />
            ),
          ),
          stagedGridFilter(
            "種別",
            taskType,
            onTaskTypeChange,
            (value, change) => (
              <TaskFilterSelect
                label="種別"
                value={value}
                placeholder="種別を選択"
                allValue={ALL_TYPES}
                allLabel="すべての種別"
                options={taskTypes.options(
                  value === ALL_TYPES ? undefined : value,
                  true,
                )}
                onValueChange={change}
              />
            ),
          ),
          stagedGridFilter(
            "期限超過",
            overdue,
            onOverdueChange,
            (value, change) => (
              <TaskFilterSelect
                label="期限"
                value={value}
                placeholder="期限を選択"
                allValue={ALL_OVERDUE}
                allLabel="すべての期限"
                options={[{ value: "overdue", label: "期限超過" }]}
                onValueChange={change}
              />
            ),
          ),
          {
            label: "開始日・終了予定日",
            controls: (close) => (
              <TaskDateConditions
                start={startDateFrom}
                due={dueDateTo}
                onCancel={close}
                onApply={(s, d) => {
                  onDatesChange(s, d);
                  close();
                }}
              />
            ),
          },
          {
            label: "タグ",
            controls: (close) => (
              <TagCondition
                value={tag}
                onCancel={close}
                onApply={(next) => {
                  onTagChange(next);
                  close();
                }}
              />
            ),
          },
        ]}
      />
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            並び順
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <TaskFilterSelect
            label="並び順"
            value={sort}
            placeholder="並び順を選択"
            options={
              board ? [BOARD_ORDER_OPTION, ...SORT_OPTIONS] : SORT_OPTIONS
            }
            onValueChange={onSortChange}
          />
        </PopoverContent>
      </Popover>
      {toolbarAction}
    </div>
  );
}

function TaskDateConditions({
  start,
  due,
  onApply,
  onCancel,
}: {
  start: string;
  due: string;
  onApply: (start: string, due: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [startDraft, setStart] = useState(start);
  const [dueDraft, setDue] = useState(due);
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(startDraft, dueDraft);
      }}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-start`}>開始日（以降）</FieldLabel>
        <Input
          id={`${id}-start`}
          type="date"
          value={startDraft}
          onChange={(event) => setStart(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-due`}>終了予定日（まで）</FieldLabel>
        <Input
          id={`${id}-due`}
          type="date"
          value={dueDraft}
          onChange={(event) => setDue(event.target.value)}
        />
      </Field>
      <div className="flex justify-end gap-1">
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          取消
        </Button>
        <Button type="submit" size="sm">
          適用
        </Button>
      </div>
    </form>
  );
}

function TagCondition({
  value,
  onApply,
  onCancel,
}: {
  value: string;
  onApply: (value: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(draft.trim());
      }}
    >
      <Input
        aria-label="タグ"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.nativeEvent.isComposing || event.keyCode === 229)
          )
            event.preventDefault();
        }}
      />
      <div className="flex justify-end gap-1">
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          取消
        </Button>
        <Button type="submit" size="sm">
          適用
        </Button>
      </div>
    </form>
  );
}
