"use client";

import { useManagementNavigation } from "@/hooks/use-management-navigation";

import { useMemo, useRef } from "react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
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

import { PROJECT_STATUS_OPTIONS } from "../../constants/project-form";
import { useProjects } from "../../hooks/use-projects";
import { ProjectsTable } from "../tables/projects-table";

const PAGE_SIZE = 20;
const ALL_STATUSES = "all";

type ProjectListPageProps = {
  title: string;
  description: string;
  detailBasePath: string;
  createHref?: string;
  memberOnly?: boolean;
};

export function ProjectListPage({
  title,
  description,
  detailBasePath,
  createHref,
  memberOnly = false,
}: ProjectListPageProps) {
  const { to } = useManagementNavigation(detailBasePath);
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [searchInput, setSearchInput] = useListSearchInput(q);
  const [rawStatus, setStatus] = useUrlFilterState("status", ALL_STATUSES);
  const selectedStatus = PROJECT_STATUS_OPTIONS.find(
    ({ value }) => value === rawStatus,
  );
  const status = selectedStatus?.value ?? ALL_STATUSES;
  const searchField = useRef<HTMLInputElement>(null);
  const projectListParams = useMemo(
    () => ({
      page,
      page_size: PAGE_SIZE,
      q: q || undefined,
      status: status === ALL_STATUSES ? undefined : status,
      member_only: memberOnly || undefined,
    }),
    [page, q, status, memberOnly],
  );
  const { projects, total, isLoading, isFetching, error, refetch } =
    useProjects(projectListParams);

  const applySearch = (value: string) => {
    setPage(1);
    setQ(value);
  };

  const handleStatusChange = (value: string) => {
    setPage(1);
    setStatus(value);
  };
  const filters: AppliedFilter[] = [];
  if (q)
    filters.push({
      key: "q",
      label: `検索「${q}」`,
      onRemove: () => applySearch(""),
    });
  if (selectedStatus)
    filters.push({
      key: "status",
      label: `ステータス ${selectedStatus.label}`,
      onRemove: () => handleStatusChange(ALL_STATUSES),
    });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          createHref ? (
            <Button asChild>
              <Link href={to(createHref)}>プロジェクト登録</Link>
            </Button>
          ) : null
        }
      />
      <SearchFilterBar
        searchValue={searchInput}
        searchInputRef={searchField}
        searchPlaceholder="コード、名称、説明で検索"
        searchMaxLength={200}
        onSearchValueChange={setSearchInput}
        onSearch={() => applySearch(searchInput.trim().slice(0, 200))}
      >
        <Select value={status} onValueChange={handleStatusChange}>
          <SelectTrigger
            aria-label="プロジェクトのステータス"
            className="w-full sm:w-40"
          >
            <SelectValue placeholder="ステータス" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={ALL_STATUSES}>すべて</SelectItem>
              {PROJECT_STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </SearchFilterBar>
      <AppliedFilters
        filters={filters}
        hasUnappliedSearch={searchInput.trim() !== q}
        returnFocus={() => searchField.current?.focus({ preventScroll: true })}
        onReset={() => {
          setSearchInput("");
          applySearch("");
          setStatus(ALL_STATUSES);
        }}
      />
      {error ? (
        <DataLoadError
          error={error}
          resourceName="プロジェクト"
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <ProjectsTable
            projects={projects}
            isLoading={isLoading}
            detailBasePath={detailBasePath}
            to={createHref ? to : undefined}
            emptyMessage={
              q || status !== ALL_STATUSES
                ? "条件に一致するプロジェクトがありません。"
                : memberOnly
                  ? "参加しているプロジェクトはありません。"
                  : "プロジェクトはまだありません。"
            }
          />
          <DataPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            currentCount={projects.length}
            isFetching={isFetching}
            isLoading={isLoading}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
