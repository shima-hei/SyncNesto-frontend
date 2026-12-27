"use client";

import type { ReactNode } from "react";
import type {
  SystemUserMembershipRead,
  TenantMemberRead,
} from "@/lib/api/generated/model";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { GridFilterPopover } from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { Checkbox } from "@/components/ui/checkbox";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { TENANT_ROLE_LABELS } from "../constants/roles";
import { filterMemberships, selectedOptions } from "../lib/membership-filters";

const statuses = { active: "有効", suspended: "停止中" };

function useChoices(
  param: string,
  label: string,
  labels: Record<string, string>,
) {
  const [raw, set] = useUrlFilterState(param, "");
  const selected = selectedOptions(raw, labels);
  const change = (key: string, checked: boolean) =>
    set((previous) => {
      const next = new Set(selectedOptions(previous, labels));
      if (checked) next.add(key);
      else next.delete(key);
      return [...next].join(",");
    });
  return {
    selected,
    chips: selected.map((key) => ({
      key: param + ":" + key,
      label: label + " · " + labels[key],
      onRemove: () => change(key, false),
    })),
    condition: {
      label,
      controls: () => (
        <fieldset className="grid gap-1">
          <legend className="sr-only">{label}</legend>
          {Object.entries(labels).map(([key, text]) => (
            <label
              key={key}
              className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-muted"
            >
              <Checkbox
                checked={selected.includes(key)}
                onCheckedChange={(value) => change(key, value === true)}
              />
              {text}
            </label>
          ))}
        </fieldset>
      ),
    },
  };
}

// Both endpoints return a complete, permission-scoped list. Keep the
// original order until the grid applies the user's chosen sort.
export function MembershipList<
  T extends TenantMemberRead | SystemUserMembershipRead,
>({
  view,
  rows,
  children,
  editing = false,
}: {
  view: "members" | "organizations";
  rows: readonly T[];
  editing?: boolean;
  children: (visible: T[], emptyMessage: string) => ReactNode;
}) {
  const members = view === "members";
  const [query, setQuery] = useUrlFilterState("memberQ", "");
  const [input, setInput] = useListSearchInput(query);
  const role = useChoices("memberRole", "組織内の役割", TENANT_ROLE_LABELS);
  const status = useChoices("memberStatus", "所属状態", statuses);
  const organization = useChoices("tenantStatus", "組織の状態", statuses);
  const filters = members ? [role, status] : [role, status, organization];
  const chips = filters.flatMap((filter) => filter.chips);
  const visible = filterMemberships(rows, {
    query,
    roles: role.selected,
    statuses: status.selected,
    organizations: members ? [] : organization.selected,
  });
  const emptyMessage =
    query || chips.length
      ? "条件に一致する所属はありません。"
      : members
        ? "組織メンバーはまだ登録されていません。"
        : "所属している組織はありません。";

  return (
    <>
      <div inert={editing}>
        <SearchFilterBar
          searchValue={input}
          searchPlaceholder={
            members
              ? "氏名・メール・部署・役職で検索"
              : "組織名・氏名・部署・役職で検索"
          }
          searchMaxLength={200}
          onSearchValueChange={setInput}
          onSearch={() => setQuery(input.trim().slice(0, 200))}
          applied={{
            query,
            clearQuery: () => {
              setQuery("");
              setInput("");
            },
            filters: chips,
          }}
        >
          <GridToolbar
            className="col-span-full"
            label={members ? "組織メンバーの絞り込み" : "所属組織の絞り込み"}
          >
            <GridFilterPopover
              count={chips.length}
              conditions={filters.map((filter) => filter.condition)}
            />
          </GridToolbar>
        </SearchFilterBar>
      </div>
      {editing && (
        <p role="status" className="text-sm text-muted-foreground">
          名前を保存するか、編集を取り消すと検索や絞り込みができます。
        </p>
      )}
      {children(visible, emptyMessage)}
    </>
  );
}
