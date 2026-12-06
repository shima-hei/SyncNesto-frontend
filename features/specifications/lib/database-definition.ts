import type {
  DatabaseColumn,
  DatabaseSpecification,
} from "@/lib/api/generated/model";

export function databaseColumnType(column: DatabaseColumn) {
  if (column.data_type === "varchar" && column.length != null)
    return `varchar(${column.length})`;
  if (column.data_type === "numeric" && column.precision != null)
    return `numeric(${column.precision}${column.scale == null ? "" : `, ${column.scale}`})`;
  return column.data_type || "未確定";
}

export function databaseColumnKeys(content: DatabaseSpecification) {
  const keys = new Map<string, Set<string>>();
  for (const rule of content.constraints ?? []) {
    const marker =
      rule.kind === "primary_key"
        ? "PK"
        : rule.kind === "foreign_key"
          ? "FK"
          : undefined;
    if (!marker) continue;
    for (const column of rule.column_ids ?? []) {
      if (!keys.has(column)) keys.set(column, new Set());
      keys.get(column)?.add(marker);
    }
  }
  return keys;
}
