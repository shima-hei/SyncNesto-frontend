"use client";

import { WorkspaceFrame } from "@/components/shared/layout/workspace-frame";
import { useMemo } from "react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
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
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [searchInput, setSearchInput] = useListSearchInput(q);
  const [rawStatus, setStatus] = useUrlFilterState("status", ALL_STATUSES);
  const status = PROJECT_STATUS_OPTIONS.some(({ value }) => value === rawStatus)
    ? rawStatus
    : ALL_STATUSES;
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

  const handleSearch = () => {
    setPage(1);
    setQ(searchInput.trim().slice(0, 200));
  };

  const handleStatusChange = (value: string) => {
    setPage(1);
    setStatus(value);
  };

  return (
    <WorkspaceFrame template="collection" contentClassName="gap-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          createHref ? (
            <Button asChild>
              <Link href={createHref}>プロジェクト登録</Link>
            </Button>
          ) : null
        }
      />
      <SearchFilterBar
        searchValue={searchInput}
        searchPlaceholder="コード、名称、説明で検索"
        searchMaxLength={200}
        onSearchValueChange={setSearchInput}
        onSearch={handleSearch}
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
    </WorkspaceFrame>
  );
}
