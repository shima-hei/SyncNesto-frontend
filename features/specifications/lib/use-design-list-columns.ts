"use client";

import { useState } from "react";
import {
  useGridColumnPreferences,
  type GridColumns,
} from "@/hooks/use-grid-column-preferences";
import { useScreenViewPreference } from "./screen-view-preference";

export function useDesignListColumns<Id extends string>(
  projectId: number,
  field: string,
  definitions: GridColumns<Id>,
  primaryId: Id,
  titleId: Id,
) {
  const layout = useGridColumnPreferences(projectId, field, definitions);
  const [storedOrder, storeOrder] = useScreenViewPreference<string>(
    projectId,
    `${field}:order`,
    "",
  );
  const [titleFixed, setTitleFixed] = useScreenViewPreference<boolean>(
    projectId,
    `${field}:pinned-title`,
    false,
  );
  const [preview, setPreview] = useState<{ id: Id; width: number }>();
  const lookup = new Map(layout.columns.map((column) => [column.id, column]));
  const order = new Set([
    primaryId,
    ...(titleFixed ? [titleId] : []),
    ...storedOrder.split(",").filter((id): id is Id => lookup.has(id as Id)),
    ...lookup.keys(),
  ]);
  const columns = [...order].map((id) => ({
    ...lookup.get(id)!,
    fixed: id === primaryId || (titleFixed && id === titleId),
    canFix: id === titleId,
    canMove: id !== primaryId && !(titleFixed && id === titleId),
  }));

  return {
    ...layout,
    columns,
    widths: preview
      ? { ...layout.widths, [preview.id]: preview.width }
      : layout.widths,
    previewWidth: (id: Id, width?: number) =>
      setPreview(width === undefined ? undefined : { id, width }),
    visible: columns
      .filter((column) => column.visible)
      .map((column) => column.id),
    titleFixed,
    onFixed: (id: Id, fixed: boolean) => {
      if (id === titleId) setTitleFixed(fixed);
    },
    onMove: (id: Id, direction: -1 | 1) => {
      const position = columns.findIndex((column) => column.id === id);
      const adjacent = position + direction;
      if (!columns[position]?.canMove || !columns[adjacent]?.canMove) return;
      const next = [...order];
      [next[position], next[adjacent]] = [next[adjacent], next[position]];
      storeOrder(next.join(","));
    },
    reset: () => {
      layout.reset();
      storeOrder("");
      setTitleFixed(false);
    },
  };
}
