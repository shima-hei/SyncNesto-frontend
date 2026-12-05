"use client";

import { ClickableTableRow } from "@/components/shared/tables/clickable-table-row";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { TableEmptyRow } from "@/components/shared/tables/table-empty-row";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RequirementDocumentRead } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";

import { RequirementDocumentStatusBadge } from "../shared/requirement-badges";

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
    return <TableListSkeleton widths={["w-48", "w-24", "w-20", "w-28"]} />;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>要件定義書</TableHead>
          <TableHead>ステータス</TableHead>
          <TableHead>対象システム</TableHead>
          <TableHead>更新日時</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {documents.length ? (
          documents.map((document) => (
            <ClickableTableRow
              key={document.id}
              href={`/projects/joined/${projectId}/requirements/${document.id}`}
              hasDetailLink
            >
              <TableCell>
                <TableDetailLink
                  href={`/projects/joined/${projectId}/requirements/${document.id}`}
                  label={document.title}
                  secondary={document.document_code}
                />
              </TableCell>
              <TableCell>
                <RequirementDocumentStatusBadge status={document.status} />
              </TableCell>
              <TableCell>
                <span
                  className="block max-w-48 truncate"
                  title={document.target_system_name ?? undefined}
                >
                  {document.target_system_name ?? "-"}
                </span>
              </TableCell>
              <TableCell className="tabular-nums">
                {formatDateTime(document.updated_at)}
              </TableCell>
            </ClickableTableRow>
          ))
        ) : (
          <TableEmptyRow colSpan={4} message={emptyMessage} />
        )}
      </TableBody>
    </Table>
  );
}
