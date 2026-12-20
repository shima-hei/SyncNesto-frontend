"use client";

import { useMemo } from "react";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import {
  useProjectViewPreference,
  type ViewScope,
} from "./use-project-view-preference";

export type GridColumns<Id extends string> = Record<
  Id,
  { label: string; width: number; required?: boolean; defaultVisible?: boolean }
>;

type Preference<Id extends string> = Partial<Record<Id, number | "hidden">>;
function readPreferences<Id extends string>(
  raw: string,
  columns: GridColumns<Id>,
) {
  const values: Preference<Id> = {};
  try {
    const saved = JSON.parse(raw) as Preference<Id> | null;
    for (const id of Object.keys(columns) as Id[]) {
      const value = saved?.[id];
      if (value === "hidden" && !columns[id].required) values[id] = value;
      if (typeof value === "number" && Number.isFinite(value))
        values[id] = clampGridColumnWidth(value);
    }
  } catch {
    /* Format errors use the defaults. */
  }
  return values;
}

export function useGridColumnPreferences<Id extends string>(
  projectId: ViewScope,
  key: string,
  definitions: GridColumns<Id>,
  fallback = "",
  tenantScoped = false,
) {
  const [raw, store] = useProjectViewPreference<string>(
    projectId,
    key,
    "",
    tenantScoped,
  );
  const source = raw || fallback;
  const values = useMemo(
    () => readPreferences(source, definitions),
    [source, definitions],
  );
  function save(id: Id, value: number | "hidden" | undefined) {
    store((current) =>
      JSON.stringify({
        ...readPreferences(current || fallback, definitions),
        [id]: value,
      }),
    );
  }
  const columns = (Object.keys(definitions) as Id[]).map((id) => ({
    id,
    ...definitions[id],
    width: typeof values[id] === "number" ? values[id] : definitions[id].width,
    visible:
      values[id] !== "hidden" &&
      (typeof values[id] === "number" ||
        definitions[id].defaultVisible !== false),
  }));
  return {
    columns,
    hasWidth: (id: Id) => typeof values[id] === "number",
    widths: Object.fromEntries(
      columns.map((column) => [column.id, column.width]),
    ) as Record<Id, number>,
    visible: columns
      .filter((column) => column.visible)
      .map((column) => column.id),
    onWidth: (id: Id, width: number) => save(id, width),
    clearWidth: (id: Id) => save(id, undefined),
    onVisibility: (id: Id, visible: boolean) =>
      save(
        id,
        visible
          ? definitions[id].defaultVisible === false
            ? definitions[id].width
            : undefined
          : "hidden",
      ),
    reset: () => store(fallback ? "{}" : ""),
  };
}
