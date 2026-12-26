"use client";

import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { ProjectListItem } from "@/lib/api/generated/model";
import { formatDate, formatDateTime } from "@/lib/format/date";
import { getProjectStatusLabel } from "../../constants/project-form";
import { ProjectStatusBadge } from "../shared/project-status-badge";

type Column = "name" | "status" | "start" | "end" | "updated";
const columns: GridColumns<Column> = {
  name: { label: "プロジェクト", width: 304, required: true },
  status: { label: "ステータス", width: 152 },
  start: { label: "開始日", width: 136 },
  end: { label: "終了日", width: 136 },
  updated: { label: "更新日時", width: 178 },
};

function projectText(project: ProjectListItem, column: Column) {
  switch (column) {
    case "name":
      return [project.name, project.project_code].join(" ");
    case "status":
      return getProjectStatusLabel(project.status);
    case "start":
      return formatDate(project.start_date);
    case "end":
      return formatDate(project.end_date);
    case "updated":
      return formatDateTime(project.updated_at);
  }
}

type ProjectsTableProps = {
  projects: ProjectListItem[];
  isLoading: boolean;
  detailBasePath: string;
  to?: (href: string) => string;
  emptyMessage: string;
};

export function ProjectsTable({
  projects,
  isLoading,
  detailBasePath,
  to,
  emptyMessage,
}: ProjectsTableProps) {
  if (isLoading) {
    return <TableListSkeleton widths={["w-48", "w-24", "w-20", "w-28"]} />;
  }
  const href = (project: ProjectListItem) => {
    const target = `${detailBasePath}/${project.id}`;
    return to ? to(target) : target;
  };
  return (
    <EntityListTable<ProjectListItem, Column>
      projectId="organization"
      preference={`projects:${detailBasePath}`}
      label="プロジェクト一覧"
      columns={columns}
      identifier="name"
      title="name"
      pinnable="status"
      rows={projects}
      getHref={href}
      localOrder={{
        scope: "page",
        fields: [
          { key: "name", read: (row) => row.name },
          { key: "status", read: (row) => getProjectStatusLabel(row.status) },
          { key: "start", read: (row) => row.start_date ?? "" },
          { key: "end", read: (row) => row.end_date ?? "" },
          { key: "updated", read: (row) => Date.parse(row.updated_at) },
        ],
      }}
      clipboardValue={projectText}
      renderCell={(project, column) => {
        if (column === "name")
          return (
            <TableDetailLink
              href={href(project)}
              className="w-full max-w-full"
              label={project.name}
              secondary={project.project_code}
            />
          );
        if (column === "status")
          return <ProjectStatusBadge status={project.status} />;
        return projectText(project, column);
      }}
      emptyMessage={emptyMessage}
    />
  );
}
