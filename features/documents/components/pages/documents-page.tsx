"use client";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";

import Link from "next/link";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import { getApiTenant } from "@/lib/api/tenant-context";
import { useDocumentNavigation } from "../shared/use-document-navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/shared/layout/page-header";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import {
  EntityTitleEditor,
  TitleEditBlocked,
} from "@/components/shared/grids/grid-title-editor";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { Button } from "@/components/ui/button";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import { useEntityListPaste } from "@/components/shared/grids/use-entity-list-paste";
import { EntityListPastePreview } from "@/components/shared/grids/entity-list-paste-preview";
import {
  planEntityListPaste,
  titlePasteValue,
} from "@/lib/tables/entity-list-paste";
import type { DocumentListItem, DocumentRead } from "@/lib/api/generated/model";
import {
  canCreateDocument,
  canUpdateDocument,
} from "@/features/auth/utils/authorization";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import {
  listDocumentsProjectsProjectIdDocumentsGet as listDocuments,
  readDocumentProjectsProjectIdDocumentsDocumentIdGet as readDocument,
  updateDocumentProjectsProjectIdDocumentsDocumentIdPatch as updateDocument,
} from "@/lib/api/generated/documents/documents";
import { formatDateTime } from "@/lib/format/date";
import { documentKeys } from "../../lib/document";
import { DocumentLoadError } from "../shared/document-feedback";

type Column = "id" | "title" | "version" | "updated";
const columns: GridColumns<Column> = {
  id: { label: "ID", width: 80, required: true },
  title: { label: "ドキュメント", width: 344, required: true },
  version: { label: "版", width: 72 },
  updated: { label: "更新日時", width: 160 },
};

export function DocumentsPage({ projectId }: { projectId: number }) {
  const { detailHref, createHref } = useDocumentNavigation(projectId);
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [search, setSearch] = useListSearchInput(q);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: [...documentKeys.all(projectId), "list", page, q],
    queryFn: () =>
      listDocuments(projectId, { page, page_size: 20, q: q || undefined }),
  });
  const items = query.data?.items ?? [];
  const canUpdate =
    canUpdateDocument(currentProjectRole) &&
    query.isSuccess &&
    !query.isPlaceholderData;
  const { tenant } = useTenant();
  function checkTenant() {
    if (getApiTenant() !== (tenant?.id ?? null))
      throw new TitleEditBlocked(
        "組織が切り替わりました。一覧を開き直してください。",
      );
  }
  async function read(id: number) {
    checkTenant();
    const result = await readDocument(projectId, id);
    checkTenant();
    if (result.id !== id || result.project_id !== projectId)
      throw new TitleEditBlocked("対象のドキュメントを確認できませんでした。");
    return result;
  }
  const code = (row: DocumentListItem) => "#" + row.id;
  async function saveTitle(id: number, title: string, version: number) {
    const current = await read(id).catch((error) => {
      if (error instanceof TitleEditBlocked) throw error;
      throw new TitleEditBlocked(
        "本文を確認できなかったため保存していません。",
      );
    });
    if (current.version !== version)
      throw new TitleEditBlocked(
        "ドキュメントが更新されています。最新の名前を確認してください。",
        true,
        {
          id: current.id,
          project_id: current.project_id,
          version: current.version,
          title: current.title,
        },
      );
    return updateDocument(projectId, id, {
      title,
      version,
      body: current.body,
    });
  }
  function remember(saved: DocumentRead) {
    cache.setQueryData(documentKeys.detail(projectId, saved.id), saved);
  }
  const invalidate = () =>
    cache.invalidateQueries({ queryKey: documentKeys.all(projectId) });
  const refresh = async (saved: DocumentRead) => {
    remember(saved);
    await invalidate();
  };
  const paste = useEntityListPaste<
    DocumentListItem,
    { title: string },
    DocumentRead
  >({
    items,
    projectId,
    canUpdate,
    read,
    refresh,
    code,
    plan: (cells, rows) =>
      planEntityListPaste<DocumentListItem, { title: string }>(
        cells,
        rows,
        (row) => code(row) + " · 版 " + row.version,
        (row, column, input) =>
          column === "title"
            ? titlePasteValue(row.title, input, 200)
            : undefined,
      ),
    save: async (row, { title }) =>
      remember(await saveTitle(row.id, title, row.version)),
    afterSave: invalidate,
    describe: (latest) => "現在の名前は " + latest.title + " です。",
  });
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="ドキュメント"
        description="作業ガイドや議事録を、本文・添付・関連する業務とまとめて管理します。"
        actions={
          canCreateDocument(currentProjectRole) ? (
            <Button asChild>
              <Link href={createHref}>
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
        applied={{
          query: q,
          clearQuery: () => {
            setPage(1);
            setSearch("");
            setQ("");
          },
        }}
        searchPlaceholder="タイトル・本文で検索"
        searchMaxLength={200}
        onSearchValueChange={setSearch}
        onSearch={() => {
          setPage(1);
          setQ(search.trim().slice(0, 200));
        }}
      />
      <EntityListPastePreview
        paste={paste}
        unit="ドキュメント"
        target="ドキュメント名"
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
              onPaste={canUpdate ? paste.prepare : undefined}
              label="ドキュメント一覧"
              columns={columns}
              identifier="id"
              title="title"
              rows={items}
              localOrder={{
                scope: "page",
                fields: [
                  { key: "id", read: (row) => row.id },
                  { key: "title", read: (row) => row.title },
                  { key: "version", read: (row) => row.version },
                  { key: "updated", read: (row) => Date.parse(row.updated_at) },
                ],
              }}
              getHref={(document) => detailHref(document.id)}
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
              renderCell={(document, column, moveByTab) => {
                switch (column) {
                  case "id":
                    return (
                      <span className="tabular-nums text-muted-foreground">
                        {document.id}
                      </span>
                    );
                  case "title": {
                    const link = (
                      <TableDetailLink
                        href={detailHref(document.id)}
                        label={document.title}
                        className="w-full max-w-none"
                      />
                    );
                    if (!canUpdate || paste.pending || paste.unknown)
                      return link;
                    const single =
                      paste.single?.row.id === document.id
                        ? paste.single
                        : undefined;
                    return (
                      <EntityTitleEditor
                        node={{ ...document, project_id: projectId }}
                        maxLength={200}
                        readTitle={() => read(document.id)}
                        saveTitle={(title, version) =>
                          saveTitle(document.id, title, version)
                        }
                        onSave={refresh}
                        pasteEdit={
                          single
                            ? {
                                after: single.values.title,
                                before: single.row.title,
                                version: single.row.version,
                              }
                            : undefined
                        }
                        onPasteClose={paste.close}
                        onTab={moveByTab}
                      >
                        {link}
                      </EntityTitleEditor>
                    );
                  }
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
