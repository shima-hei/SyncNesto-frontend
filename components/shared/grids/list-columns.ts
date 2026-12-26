import type { ReactNode } from "react";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";

// Only the displayed values supplied by the view may be copied or sorted.
// Never serialize API rows, which can contain extra, non-visible fields.
export function listColumns<Row, Column extends string>(
  scope: "page" | "all",
  columns: Record<
    Column,
    GridColumns<Column>[Column] & {
      text: (row: Row) => string;
      sortBy?: (row: Row) => string | number;
      render?: (row: Row) => ReactNode;
    }
  >,
) {
  const fields = (Object.keys(columns) as Column[]).map((key) => ({
    key,
    read: columns[key].sortBy ?? columns[key].text,
  }));
  return {
    columns,
    localOrder: { scope, fields },
    clipboardValue: (row: Row, key: Column) => columns[key].text(row),
    renderCell: (row: Row, key: Column) => {
      const field = columns[key];
      return field.render ? field.render(row) : field.text(row);
    },
  };
}
