"use client";

import { useEntityListPaste } from "@/components/shared/grids/use-entity-list-paste";
import {
  planRequirementGridPaste,
  requirementGridCode,
  type RequirementGridRow,
  type RequirementGridValues,
} from "../lib/requirement-grid-paste";
import { getRequirementPriorityLabel } from "../constants/requirement-options";

export function useRequirementGridPaste<Row extends RequirementGridRow>({
  projectId,
  documentId,
  items,
  canUpdate,
  save,
  read,
  refresh,
}: {
  projectId: number;
  documentId?: number;
  items: readonly Row[];
  canUpdate: boolean;
  save: (row: Row, data: RequirementGridValues) => Promise<unknown>;
  read: (id: number) => Promise<Row>;
  refresh: (row: Row) => Promise<void>;
}) {
  const paste = useEntityListPaste<Row, RequirementGridValues>({
    projectId,
    documentId,
    items,
    canUpdate,
    save,
    read,
    refresh,
    plan: planRequirementGridPaste,
    code: requirementGridCode,
    priorityLabel: getRequirementPriorityLabel,
    describe: (latest, values) =>
      [
        values.title !== undefined
          ? "現在の名前は " + latest.title + " です。"
          : "",
        values.priority !== undefined && "requirement_code" in latest
          ? "現在の優先度は " +
            getRequirementPriorityLabel(latest.priority) +
            " です。"
          : "",
      ].join(""),
  });
  return {
    ...paste,
    setSingleValue: (priority: string) => paste.setSingleValues({ priority }),
  };
}
