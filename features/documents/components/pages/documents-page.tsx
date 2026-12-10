"use client";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/shared/layout/page-header";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { Button } from "@/components/ui/button";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { DocumentListItem } from "@/lib/api/generated/model";
import { canCreateDocument } from "@/features/auth/utils/authorization";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { listDocumentsProjectsProjectIdDocumentsGet as listDocuments } from "@/lib/api/generated/documents/documents";
import { formatDateTime } from "@/lib/format/date";
import { documentKeys, documentsHref } from "../../lib/document";
import { DocumentLoadError } from "../shared/document-feedback";

type Column = "id" | "title" | "version" | "updated";
const columns: GridColumns<Column> = {
  id: { label: "ID", width: 80, required: true },
  title: { label: "ドキュメント", width: 344, required: true },
  version: { label: "版", width: 72 },
  updated: { label: "更新日時", width: 160 },
};

export function DocumentsPage({ projectId }: { projectId: number }) {
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [search, setSearch] = useListSearchInput(q);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const query = useQuery({
    queryKey: [...documentKeys.all(projectId), "list", page, q],
    queryFn: () =>
      listDocuments(projectId, { page, page_size: 20, q: q || undefined }),
  });
  const items = query.data?.items ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="ドキュメント"
        description="作業ガイドや議事録を、本文・添付・関連する業務とまとめて管理します。"
        actions={
          canCreateDocument(currentProjectRole) ? (
            <Button asChild>
              <Link href={`${documentsHref(projectId)}/new`}>
                <PlusIcon data-icon="inline-start" />
                ドキュメント登録
              </Link>
            </Button>
          ) : null
        }
      />
      <SearchFilterBar
        searchValue={search}
        searchLabel="ドキュメントを検索"
        searchPlaceholder="タイトル・本文で検索"
        searchMaxLength={200}
        onSearchValueChange={setSearch}
        onSearch={() => {
          setPage(1);
          setQ(search.trim().slice(0, 200));
        }}
      />
      {query.error ? (
        <DocumentLoadError
          error={query.error}
          projectId={projectId}
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          {query.isPending ? (
            <TableListSkeleton widths={["w-48", "w-16", "w-28"]} />
          ) : (
            <EntityListTable<DocumentListItem, Column>
              projectId={projectId}
              preference="documents-list"
              label="ドキュメント一覧"
              columns={columns}
              identifier="id"
              title="title"
              rows={items}
              getHref={(document) => documentsHref(projectId, document.id)}
              clipboardValue={(document, column) => {
                switch (column) {
                  case "id":
                    return document.id;
                  case "title":
                    return document.title;
                  case "version":
                    return document.version;
                  case "updated":
                    return formatDateTime(document.updated_at);
                }
              }}
              emptyMessage={
                q
                  ? "条件に一致するドキュメントがありません。"
                  : "ドキュメントがありません。"
              }
              renderCell={(document, column) => {
                switch (column) {
                  case "id":
                    return (
                      <span className="tabular-nums text-muted-foreground">
                        {document.id}
                      </span>
                    );
                  case "title":
                    return (
                      <TableDetailLink
                        href={documentsHref(projectId, document.id)}
                        label={document.title}
                        className="w-full max-w-none"
                      />
                    );
                  case "version":
                    return (
                      <span className="tabular-nums">{document.version}</span>
                    );
                  case "updated":
                    return (
                      <span className="tabular-nums">
                        {formatDateTime(document.updated_at)}
                      </span>
                    );
                }
              }}
            />
          )}
          <DataPagination
            page={page}
            pageSize={20}
            total={query.data?.total ?? 0}
            currentCount={items.length}
            isFetching={query.isFetching}
            isLoading={query.isPending}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
