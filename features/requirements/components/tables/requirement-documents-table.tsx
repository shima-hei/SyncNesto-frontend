"use client";

import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { RequirementDocumentRead } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";

import { getRequirementDocumentStatusLabel } from "../../constants/requirement-options";
import { RequirementDocumentStatusBadge } from "../shared/requirement-badges";

type Column = "code" | "title" | "status" | "system" | "updated";
const columns: GridColumns<Column> = {
  code: { label: "ID", width: 104, required: true },
  title: { label: "要件定義書", width: 248, required: true },
  status: { label: "ステータス", width: 128 },
  system: { label: "対象システム", width: 202 },
  updated: { label: "更新日時", width: 162 },
};

type RequirementDocumentsTableProps = {
  projectId: number;
  documents: RequirementDocumentRead[];
  isLoading: boolean;
  emptyMessage: string;
};

export function RequirementDocumentsTable({
  projectId,
  documents,
  isLoading,
  emptyMessage,
}: RequirementDocumentsTableProps) {
  if (isLoading) {
    return (
      <TableListSkeleton widths={["w-20", "w-48", "w-24", "w-20", "w-28"]} />
    );
  }

  const href = (document: RequirementDocumentRead) =>
    `/projects/joined/${projectId}/requirements/${document.id}`;
  return (
    <EntityListTable<RequirementDocumentRead, Column>
      projectId={projectId}
      preference="requirement-documents"
      label="要件定義書一覧"
      columns={columns}
      identifier="code"
      title="title"
      rows={documents}
      getHref={href}
      clipboardValue={(document, column) => {
        switch (column) {
          case "code":
            return document.document_code;
          case "title":
            return document.title;
          case "status":
            return getRequirementDocumentStatusLabel(document.status);
          case "system":
            return document.target_system_name;
          case "updated":
            return formatDateTime(document.updated_at);
        }
      }}
      emptyMessage={emptyMessage}
      renderCell={(document, column) => {
        switch (column) {
          case "code":
            return (
              <span
                className="block truncate text-muted-foreground"
                title={document.document_code}
              >
                {document.document_code}
              </span>
            );
          case "title":
            return (
              <TableDetailLink
                href={href(document)}
                label={document.title}
                className="w-full max-w-none"
              />
            );
          case "status":
            return <RequirementDocumentStatusBadge status={document.status} />;
          case "system":
            return (
              <span
                className="block truncate"
                title={document.target_system_name ?? undefined}
              >
                {document.target_system_name || "—"}
              </span>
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
  );
}
