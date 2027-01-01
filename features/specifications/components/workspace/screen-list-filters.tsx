"use client";

import { GridFilterPanel } from "@/components/shared/grids/grid-filter-panel";
import type {
  CollectionRead,
  ScreenListMember,
} from "@/lib/api/generated/model";
import { implementationFilterLabels } from "../../lib/implementation-status";
import { statusLabels } from "../../lib/specification";
import { screenKinds } from "../../lib/workspace";

export type ScreenListFilterValues = {
  screenKind: string;
  status: string;
  implementation: string;
  assignee: string;
  group: string;
  unclassified: boolean;
};

export const emptyScreenListFilters: ScreenListFilterValues = {
  screenKind: "",
  status: "",
  implementation: "",
  assignee: "",
  group: "",
  unclassified: false,
};

export function ScreenListFilters({
  value,
  count,
  groups,
  owners,
  onChange,
}: {
  value: ScreenListFilterValues;
  count: number;
  groups: CollectionRead[];
  owners: Pick<ScreenListMember, "id" | "name">[];
  onChange: (value: ScreenListFilterValues) => void;
}) {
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
      key: "implementation",
      title: "実装状態",
      values: Object.entries(implementationFilterLabels),
    },
    {
      key: "group",
      title: "機能グループ",
      values: groups.map((group) => [group.id, group.name]),
    },
  ] as const;
  return (
    <GridFilterPanel
      value={value}
      count={count}
      onChange={onChange}
      initial={emptyScreenListFilters}
      render={(current, update) => (
        <>
          {choices.map(({ key, title, values }) => (
            <label key={key} className="grid gap-1 text-xs">
              {title}
              <select
                value={current[key]}
                className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                onChange={(event) =>
                  update({ ...current, [key]: event.target.value })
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
              checked={current.unclassified}
              onChange={(event) =>
                update({ ...current, unclassified: event.target.checked })
              }
            />
            未分類のみ
          </label>
        </>
      )}
    />
  );
}
