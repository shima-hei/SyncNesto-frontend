"use client";

import { useState } from "react";
import { orderedGridColumnIds } from "@/lib/tables/grid-column-order";
import { fitGridColumnWidths } from "@/lib/tables/grid-column-width";
import {
  useGridColumnPreferences,
  type GridColumns,
} from "./use-grid-column-preferences";
import {
  useProjectViewPreference,
  type ViewScope,
} from "./use-project-view-preference";

export function useOrderedGridColumns<Id extends string>(
  projectId: ViewScope,
  field: string,
  definitions: GridColumns<Id>,
  primaryId: Id | null,
  titleId: Id | null,
  options?: {
    titleFixedByDefault?: boolean;
    primaryFixed?: boolean;
    keepTitleSecond?: boolean;
    fill?: { available: number; candidates: Id[]; visible?: Id[] };
  },
) {
  const layout = useGridColumnPreferences(
    projectId,
    field,
    definitions,
    "",
    true,
  );
  const [storedOrder, storeOrder] = useProjectViewPreference<string>(
    projectId,
    `${field}:order`,
    "",
    true,
  );
  const [titleFixed, setTitleFixed] = useProjectViewPreference<boolean>(
    projectId,
    `${field}:pinned-title`,
    options?.titleFixedByDefault ?? false,
    true,
  );
  const [visibility, setVisibility] = useProjectViewPreference<string>(
    projectId,
    `${field}:visibility`,
    "",
    true,
  );
  function parseVisibility(raw: string): Partial<Record<Id, boolean>> {
    try {
      const value = JSON.parse(raw);
      return value && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
    } catch {
      return {};
    }
  }
  const visibilityById = parseVisibility(visibility);
  const [preview, setPreview] = useState<{ id: Id; width: number }>();
  const lookup = new Map(layout.columns.map((column) => [column.id, column]));
  const titleFirst = titleFixed || options?.keepTitleSecond;
  const order = orderedGridColumnIds(
    lookup,
    storedOrder,
    primaryId,
    titleFirst ? titleId : null,
  );
  const columns = order.map((id) => ({
    ...lookup.get(id)!,
    visible:
      Boolean(lookup.get(id)?.required) ||
      (typeof visibilityById[id] === "boolean"
        ? visibilityById[id]
        : lookup.get(id)!.visible),
    fixed:
      (id === primaryId && options?.primaryFixed !== false) ||
      (titleFixed && id === titleId),
    canFix: id === titleId,
    canMove: id !== primaryId && !(titleFirst && id === titleId),
  }));

  function moveColumn(id: Id, target: Id) {
    const position = columns.findIndex((column) => column.id === id);
    const destination = columns.findIndex((column) => column.id === target);
    if (
      position === destination ||
      !columns[position]?.canMove ||
      !columns[destination]?.canMove
    )
      return;
    const next = [...order];
    next.splice(position, 1);
    next.splice(destination, 0, id);
    storeOrder(next.join(","));
  }

  const visible = columns
    .filter((column) => column.visible)
    .map((column) => column.id);
  const requested = preview
    ? { ...layout.widths, [preview.id]: preview.width }
    : layout.widths;
  const fill = options?.fill;
  const widths = fill
    ? fitGridColumnWidths(
        requested,
        fill.visible
          ? order.filter((id) => fill.visible?.includes(id))
          : visible,
        fill.candidates,
        fill.available,
        (id) => layout.hasWidth(id) || preview?.id === id,
        (id) => definitions[id].width,
      )
    : requested;
  return {
    ...layout,
    columns: fill
      ? columns.map((col) => ({ ...col, width: widths[col.id] }))
      : columns,
    widths,
    previewWidth: (id: Id, width?: number) =>
      setPreview(width === undefined ? undefined : { id, width }),
    visible,
    titleFixed,
    onVisibility: (id: Id, visible: boolean) => {
      if (!definitions[id].required) {
        setVisibility((current) =>
          JSON.stringify({ ...parseVisibility(current), [id]: visible }),
        );
      }
    },
    onFixed: (id: Id, fixed: boolean) => {
      if (id === titleId) setTitleFixed(fixed);
    },
    moveColumn,
    onMove: (id: Id, direction: -1 | 1) => {
      const position = columns.findIndex((column) => column.id === id);
      const candidates = columns.filter(
        (column, index) =>
          column.canMove &&
          columns[position]?.visible === column.visible &&
          (direction === -1 ? index < position : index > position),
      );
      const target = direction === -1 ? candidates.at(-1) : candidates[0];
      if (target) moveColumn(id, target.id);
    },
    reset: () => {
      layout.reset();
      storeOrder("");
      setVisibility("");
      setTitleFixed(options?.titleFixedByDefault ?? false);
    },
  };
}
