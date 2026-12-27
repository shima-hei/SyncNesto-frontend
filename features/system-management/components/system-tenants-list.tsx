"use client";

import Link from "next/link";
import { useRef } from "react";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import { useManagementNavigation } from "@/hooks/use-management-navigation";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { listSystemTenantsSystemTenantsGet } from "@/lib/api/generated/system-management/system-management";
import type {
  SystemTenantRead,
  ListSystemTenantsSystemTenantsGetParams,
} from "@/lib/api/generated/model";
import { useSystemQuery } from "../hooks/use-system-query";
import { SystemStatusFilter } from "./system-status-filter";

const PAGE_SIZE = 20;
type Column = "name" | "status" | "owners" | "members";
const columns: GridColumns<Column> = {
  name: { label: "組織", width: 260, required: true },
  status: { label: "状態", width: 112 },
  owners: { label: "Owner", width: 246 },
  members: { label: "所属ユーザー", width: 146 },
};

const statusLabel = (status: string) =>
  status === "active" ? "有効" : "停止中";

function tenantText(tenant: SystemTenantRead, column: Column) {
  switch (column) {
    case "name":
      return [tenant.name, tenant.slug].join(" ");
    case "status":
      return statusLabel(tenant.status);
    case "owners":
      return (
        tenant.owners.map((owner) => owner.display_name).join("、") ||
        "有効なOwnerなし"
      );
    case "members":
      return `${tenant.member_count}人 有効 ${tenant.active_member_count}人`;
  }
}

function tenantCell(
  tenant: SystemTenantRead,
  column: Column,
  href: (tenant: SystemTenantRead) => string,
  returnLink: ReturnType<typeof useListReturnLinks>,
) {
  switch (column) {
    case "name":
      return (
        <TableDetailLink
          href={href(tenant)}
          {...returnLink(`tenant-${tenant.id}`)}
          className="w-full max-w-full"
          label={tenant.name}
          secondary={tenant.slug}
        />
      );
    case "status":
      return (
        <Badge variant={tenant.status === "active" ? "secondary" : "outline"}>
          {statusLabel(tenant.status)}
        </Badge>
      );
    case "owners":
      return tenant.owners.length ? (
        tenant.owners.map((owner) => (
          <div key={owner.user_id}>
            <Link
              href={`/system/users/${owner.user_id}?fromTenant=${tenant.id}`}
              className="block truncate underline underline-offset-4"
              title={owner.display_name}
              {...returnLink(`owner-${tenant.id}-${owner.user_id}`)}
              data-grid-native-selection=""
            >
              {owner.display_name}
            </Link>
          </div>
        ))
      ) : (
        <span className="text-muted-foreground">有効なOwnerなし</span>
      );
    case "members":
      return (
        <>
          <span className="tabular-nums">{tenant.member_count}人</span>
          <p className="text-xs text-muted-foreground">
            有効 {tenant.active_member_count}人
          </p>
        </>
      );
  }
}

export function SystemTenantsList({
  onWelcome,
  disabled,
}: {
  onWelcome: (tenant: SystemTenantRead) => void;
  disabled: boolean;
}) {
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [input, setInput] = useListSearchInput(q);
  const [rawStatus, setStatus] = useUrlFilterState("status", "all");
  const status =
    rawStatus === "active" || rawStatus === "suspended" ? rawStatus : "all";
  const params: ListSystemTenantsSystemTenantsGetParams = {
    page,
    page_size: PAGE_SIZE,
    q: q || undefined,
    status: status === "active" || status === "suspended" ? status : undefined,
  };
  const query = useSystemQuery(["tenants", params], ({ signal }) =>
    listSystemTenantsSystemTenantsGet(params, { signal }),
  );
  const searchField = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  const { to } = useManagementNavigation("/system/tenants");
  const href = (tenant: SystemTenantRead) => to(`/system/tenants/${tenant.id}`);
  const returnLink = useListReturnLinks(
    list,
    "system-tenants",
    query.isSuccess && !query.isFetching,
    "tenant-",
  );
  const filters: AppliedFilter[] = [];
  if (q)
    filters.push({
      key: "q",
      label: `検索「${q}」`,
      onRemove: () => {
        setPage(1);
        setQ("");
      },
    });
  if (status !== "all")
    filters.push({
      key: "status",
      label: `組織の状態 ${statusLabel(status)}`,
      onRemove: () => {
        setPage(1);
        setStatus("all");
      },
    });
  return (
    <section ref={list} className="flex flex-col gap-4" aria-label="組織一覧">
      <SearchFilterBar
        searchInputRef={searchField}
        searchLabel="組織を検索"
        searchValue={input}
        searchPlaceholder="組織名・識別子で検索"
        searchMaxLength={200}
        onSearchValueChange={setInput}
        onSearch={() => {
          setQ(input.trim().slice(0, 200));
          setPage(1);
        }}
      >
        <SystemStatusFilter
          value={status}
          label="組織の状態"
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </SearchFilterBar>
      <AppliedFilters
        filters={filters}
        hasUnappliedSearch={input.trim() !== q}
        returnFocus={() => searchField.current?.focus({ preventScroll: true })}
        onReset={() => {
          setPage(1);
          setInput("");
          setQ("");
          setStatus("all");
        }}
      />
      {query.isPending ? (
        <TableListSkeleton />
      ) : query.isError ? (
        <DataLoadError
          error={query.error}
          isRetrying={query.isFetching}
          resourceName="組織"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <EntityListTable<SystemTenantRead, Column>
            projectId="system"
            preference="tenants"
            label="組織一覧"
            columns={columns}
            identifier="name"
            title="name"
            pinnable="status"
            rows={query.data.items}
            getHref={href}
            linkOnly
            localOrder={{
              scope: "page",
              fields: [
                { key: "name", read: (row) => row.name },
                { key: "status", read: (row) => statusLabel(row.status) },
                { key: "owners", read: (row) => tenantText(row, "owners") },
                { key: "members", read: (row) => row.member_count },
              ],
            }}
            clipboardValue={tenantText}
            onNavigate={(tenant) =>
              returnLink(`tenant-${tenant.id}`).onNavigate()
            }
            renderCell={(tenant, column) =>
              tenantCell(tenant, column, href, returnLink)
            }
            actionLabel="発行案内"
            actionWidth={136}
            rowActions={(tenant) => (
              <Button
                variant="outline"
                size="sm"
                disabled={disabled || tenant.status !== "active"}
                onClick={() => onWelcome(tenant)}
              >
                案内メール
              </Button>
            )}
            emptyMessage={
              q || status !== "all"
                ? "条件に一致する組織がありません。"
                : "組織はまだ登録されていません。"
            }
          />
          <DataPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={query.data.total}
            currentCount={query.data.items.length}
            isFetching={query.isFetching}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
