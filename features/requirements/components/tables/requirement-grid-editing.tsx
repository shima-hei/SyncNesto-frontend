"use client";

import type { ReactNode } from "react";
import { EntityTitleEditor } from "@/components/shared/grids/grid-title-editor";
import { EntityListPastePreview } from "@/components/shared/grids/entity-list-paste-preview";
import type { useRequirementGridPaste } from "../../hooks/use-requirement-grid-paste";
import type { RequirementGridRow } from "../../lib/requirement-grid-paste";

type Paste = ReturnType<typeof useRequirementGridPaste>;

export function RequirementGridTitle<Row extends RequirementGridRow>({
  item,
  canUpdate,
  paste,
  read,
  save,
  refresh,
  moveByTab,
  children,
}: {
  item: Row;
  canUpdate: boolean;
  paste: Paste;
  read: (id: number) => Promise<Row>;
  save: (title: string, version: number) => Promise<Row>;
  refresh: (row: Row) => Promise<void>;
  moveByTab: (backward: boolean) => void;
  children: ReactNode;
}) {
  const single = paste.single?.row.id === item.id ? paste.single : undefined;
  if (!canUpdate)
    return <div className="min-w-0 whitespace-normal">{children}</div>;
  return (
    <EntityTitleEditor
      node={item}
      maxLength={255}
      saveTitle={save}
      readTitle={() => read(item.id)}
      onSave={refresh}
      onTab={moveByTab}
      pasteEdit={
        single?.values.title
          ? {
              before: single.row.title,
              after: single.values.title,
              version: single.row.version,
            }
          : undefined
      }
      onPasteClose={paste.close}
    >
      {children}
    </EntityTitleEditor>
  );
}

export function RequirementGridPastePreview({
  paste,
  unit,
}: {
  paste: Paste;
  unit: "要件" | "定義書";
}) {
  const target = unit === "要件" ? "要件名・優先度" : "要件定義書名";
  return <EntityListPastePreview paste={paste} unit={unit} target={target} />;
}
