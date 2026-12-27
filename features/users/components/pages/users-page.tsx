"use client";

import { useManagementNavigation } from "@/hooks/use-management-navigation";
import { useListReturnLinks } from "@/hooks/use-list-return-links";

import { useMemo, useRef } from "react";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
import Link from "next/link";

import { PageHeader } from "@/components/shared/layout/page-header";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useUsers } from "../../hooks/use-users";
import { UsersTable } from "../tables/users-table";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";

const PAGE_SIZE = 20;

export function UsersPage({
  withoutActiveMembership = false,
}: {
  withoutActiveMembership?: boolean;
}) {
  const { to } = useManagementNavigation("/system/users");
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [searchInput, setSearchInput] = useListSearchInput(q);
  const [rawActiveFilter, setActiveFilter] = useUrlFilterState("active", "all");
  const activeFilter = ["active", "inactive"].includes(rawActiveFilter)
    ? rawActiveFilter
    : "all";
  const defaultMembership = withoutActiveMembership ? "unassigned" : "all";
  const [rawMembershipFilter, setMembershipFilter] = useUrlFilterState(
    "membership",
    defaultMembership,
  );
  const membershipFilter = ["unassigned", "all"].includes(rawMembershipFilter)
    ? rawMembershipFilter
    : defaultMembership;
  const isActive = getIsActiveParam(activeFilter);
  const userListParams = useMemo(
    () => ({
      page,
      page_size: PAGE_SIZE,
      q: q || undefined,
      is_active: isActive,
      without_active_membership: membershipFilter === "unassigned" || undefined,
    }),
    [isActive, membershipFilter, page, q],
  );
  const { users, total, isLoading, isFetching, error, refetch } =
    useUsers(userListParams);

  const handleSearch = () => {
    setPage(1);
    setQ(searchInput.trim().slice(0, 200));
  };

  const handleActiveFilterChange = (value: string) => {
    setPage(1);
    setActiveFilter(value);
  };

  const searchField = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const returnLink = useListReturnLinks(
    root,
    "system-users",
    !error && !isLoading && !isFetching,
    "user-",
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
  if (activeFilter !== "all")
    filters.push({
      key: "active",
      label: `ユーザーの状態 ${activeFilter === "active" ? "有効" : "無効"}`,
      onRemove: () => handleActiveFilterChange("all"),
    });
  if (membershipFilter === "unassigned")
    filters.push({
      key: "membership",
      label: "有効な組織所属なし",
      onRemove: () => {
        setPage(1);
        setMembershipFilter("all");
      },
    });
  return (
    <div ref={root} className="flex flex-col gap-4">
      <PageHeader
        title="全体のユーザー管理"
        description="システムに登録されているユーザーを管理します。"
        actions={
          <Button asChild>
            <Link href={to("/system/users/new")}>ユーザー登録</Link>
          </Button>
        }
      />
      <SearchFilterBar
        searchInputRef={searchField}
        searchValue={searchInput}
        searchPlaceholder="名前、メール、部署、役職で検索"
        searchMaxLength={200}
        onSearchValueChange={setSearchInput}
        onSearch={handleSearch}
      >
        <Select value={activeFilter} onValueChange={handleActiveFilterChange}>
          <SelectTrigger aria-label="ユーザーの状態" className="w-full sm:w-36">
            <SelectValue placeholder="状態" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">すべて</SelectItem>
              <SelectItem value="active">有効</SelectItem>
              <SelectItem value="inactive">無効</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select
          value={membershipFilter}
          onValueChange={(value) => {
            setMembershipFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="組織への所属" className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">所属を問わず表示</SelectItem>
              <SelectItem value="unassigned">有効な組織所属なし</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </SearchFilterBar>
      <AppliedFilters
        filters={filters}
        hasUnappliedSearch={searchInput.trim() !== q}
        returnFocus={() => searchField.current?.focus({ preventScroll: true })}
        onReset={() => {
          setPage(1);
          setSearchInput("");
          setQ("");
          setActiveFilter("all");
          setMembershipFilter("all");
        }}
      />
      {error ? (
        <DataLoadError
          error={error}
          resourceName="ユーザー"
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <UsersTable
          to={to}
          returnLink={returnLink}
          users={users}
          isLoading={isLoading}
          emptyMessage={
            q || activeFilter !== "all" || membershipFilter !== "all"
              ? "条件に一致するユーザーがありません。"
              : "ユーザーはまだ登録されていません。"
          }
        />
      )}
      {!error ? (
        <DataPagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          currentCount={users.length}
          isFetching={isFetching}
          isLoading={isLoading}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  );
}

const getIsActiveParam = (value: string) => {
  if (value === "active") {
    return true;
  }

  if (value === "inactive") {
    return false;
  }

  return undefined;
};
