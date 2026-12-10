"use client";

import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { GridFilterChip } from "@/components/shared/grids/grid-filter-panel";
import { GridFilterPopover } from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  REQUIREMENT_PRIORITY_OPTIONS,
  REQUIREMENT_STATUS_OPTIONS,
  REQUIREMENT_TYPE_OPTIONS,
} from "../../constants/requirement-options";
import {
  ALL_REQUIREMENT_PRIORITIES,
  ALL_REQUIREMENT_STATUSES,
  ALL_REQUIREMENT_TYPES,
  REQUIREMENT_SORT_OPTIONS,
} from "../../constants/requirement-view-options";
import { RequirementOwnerFilter } from "./requirement-owner-filter";

type RequirementsListFiltersProps = {
  projectId: number;
  searchInput: string;
  status: string;
  requirementType: string;
  priority: string;
  ownerId: number | null;
  sort: string;
  onSearchInputChange: (value: string) => void;
  onSearch: () => void;
  onStatusChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onPriorityChange: (value: string) => void;
  onOwnerChange: (value: number | null) => void;
  onSortChange: (value: string) => void;
};

export function RequirementsListFilters({
  projectId,
  searchInput,
  status,
  requirementType,
  priority,
  ownerId,
  sort,
  onSearchInputChange,
  onSearch,
  onStatusChange,
  onTypeChange,
  onPriorityChange,
  onOwnerChange,
  onSortChange,
}: RequirementsListFiltersProps) {
  const conditions = [
    {
      label: "種別",
      value: requirementType,
      placeholder: "種別を選択",
      allValue: ALL_REQUIREMENT_TYPES,
      allLabel: "すべての種別",
      options: REQUIREMENT_TYPE_OPTIONS,
      onValueChange: onTypeChange,
    },
    {
      label: "ステータス",
      value: status,
      placeholder: "ステータスを選択",
      allValue: ALL_REQUIREMENT_STATUSES,
      allLabel: "すべてのステータス",
      options: REQUIREMENT_STATUS_OPTIONS,
      onValueChange: onStatusChange,
    },
    {
      label: "優先度",
      value: priority,
      placeholder: "優先度を選択",
      allValue: ALL_REQUIREMENT_PRIORITIES,
      allLabel: "すべての優先度",
      options: REQUIREMENT_PRIORITY_OPTIONS,
      onValueChange: onPriorityChange,
    },
  ];
  const active = conditions.filter(({ value, allValue }) => value !== allValue);
  const count = active.length + Number(ownerId !== null);
  return (
    <SearchFilterBar
      searchValue={searchInput}
      searchLabel="要件を検索"
      searchPlaceholder="要件コード、タイトル、説明"
      variant="compact"
      onSearchValueChange={onSearchInputChange}
      onSearch={onSearch}
    >
      <GridToolbar className="col-span-full" label="要件の絞り込み">
        <GridFilterPopover
          count={count}
          conditions={[
            ...conditions.map((condition) => ({
              label: condition.label,
              controls: (close: () => void) => (
                <RequirementFilterSelect
                  {...condition}
                  onValueChange={(value) => {
                    condition.onValueChange(value);
                    close();
                  }}
                />
              ),
            })),
            {
              label: "担当者",
              controls: (close) => (
                <RequirementOwnerFilter
                  projectId={projectId}
                  value={ownerId}
                  label="担当者"
                  onChange={(value) => {
                    onOwnerChange(value);
                    close();
                  }}
                />
              ),
            },
          ]}
        />
        <RequirementFilterSelect
          label="並び順"
          value={sort}
          placeholder="並び順を選択"
          options={REQUIREMENT_SORT_OPTIONS}
          onValueChange={onSortChange}
          compact
        />
        {active.map((condition) => (
          <GridFilterChip
            key={condition.label}
            label={`${condition.label} · ${condition.options.find(({ value }) => value === condition.value)?.label ?? condition.value}`}
            onClear={() => condition.onValueChange(condition.allValue)}
          />
        ))}
        {ownerId !== null && (
          <GridFilterChip label="担当者" onClear={() => onOwnerChange(null)} />
        )}
        {count > 1 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              for (const condition of active)
                condition.onValueChange(condition.allValue);
              if (ownerId !== null) onOwnerChange(null);
            }}
          >
            フィルタをすべて解除
          </Button>
        )}
      </GridToolbar>
    </SearchFilterBar>
  );
}

type RequirementFilterSelectProps = {
  label: string;
  value: string;
  placeholder: string;
  options: readonly { value: string; label: string }[];
  allValue?: string;
  allLabel?: string;
  onValueChange: (value: string) => void;
  compact?: boolean;
};

function RequirementFilterSelect({
  label,
  value,
  placeholder,
  options,
  allValue,
  allLabel,
  onValueChange,
  compact = false,
}: RequirementFilterSelectProps) {
  return (
    <Field className={compact ? "w-auto" : undefined}>
      {!compact && <FieldLabel>{label}</FieldLabel>}
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger
          className="w-full"
          size={compact ? "sm" : "default"}
          aria-label={label}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {allValue && allLabel ? (
              <SelectItem value={allValue}>{allLabel}</SelectItem>
            ) : null}
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
