"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  MyWorkItemKind,
  MyWorkKindCounts,
  MyWorkProject,
} from "@/lib/api/generated/model";

import { WORK_KIND_LABELS } from "../../lib/my-work";

export function WorkFilters({
  kinds,
  kind,
  counts,
  projects,
  projectId,
  onChange,
}: {
  kinds: readonly MyWorkItemKind[];
  kind: MyWorkItemKind | undefined;
  counts: MyWorkKindCounts | undefined;
  projects: MyWorkProject[] | undefined;
  projectId: number | null;
  onChange: (values: Record<string, string | null>) => void;
}) {
  const count = (value: MyWorkItemKind) => counts?.[value] ?? 0;
  const all = kinds.reduce((sum, value) => sum + count(value), 0);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={1}
        value={kind ?? "all"}
        onValueChange={(value) => {
          if (value) onChange({ kind: value === "all" ? null : value });
        }}
        aria-label="種類で絞り込む"
        className="flex-wrap"
      >
        {(["all", ...kinds] as const).map((value) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
          >
            {value === "all" ? "すべて" : WORK_KIND_LABELS[value]}
            <span className="tabular-nums">
              {counts ? (value === "all" ? all : count(value)) : "—"}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Select
        value={projectId === null ? "all" : String(projectId)}
        onValueChange={(value) =>
          onChange({ project: value === "all" ? null : value })
        }
      >
        <SelectTrigger
          aria-label="案件で絞り込む"
          className="w-56 max-w-full min-w-0"
        >
          <SelectValue placeholder="閲覧できない案件" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">すべての案件</SelectItem>
          {projects?.map((project) => (
            <SelectItem key={project.id} value={String(project.id)}>
              {project.name}（{project.count}件）
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
