export type ConflictSource = {
  id: number;
  version: number;
  project_id?: number;
  document_id?: number;
  name?: string;
  title?: string;
  priority?: string;
};

export type GridConflict = {
  id: number;
  beforeVersion: number;
  latestVersion?: number;
  fields: Array<{
    label: string;
    before: string;
    input: string;
    latest?: string;
  }>;
};

// 比較には対象行で編集した列だけを取り出す。本文や他の行の値は持ち込まない。
export function compareGridChange(
  row: ConflictSource,
  input: { title?: string; priority?: string },
  current: unknown,
  priorityLabel?: (value?: string) => string,
): GridConflict | undefined {
  const source =
    current && typeof current === "object"
      ? (current as Partial<ConflictSource>)
      : undefined;
  const latest =
    source &&
    source.id === row.id &&
    (row.project_id === undefined || source.project_id === row.project_id) &&
    (row.document_id === undefined || source.document_id === row.document_id) &&
    typeof source.version === "number" &&
    Number.isSafeInteger(source.version) &&
    source.version > row.version
      ? source
      : undefined;
  const fields: GridConflict["fields"] = [];
  const before = row.title ?? row.name;
  if (input.title !== undefined && before !== undefined) {
    const value = latest?.title ?? latest?.name;
    fields.push({
      label: "名前",
      before,
      input: input.title,
      latest: typeof value === "string" ? value : undefined,
    });
  }
  if (input.priority !== undefined && priorityLabel) {
    fields.push({
      label: "優先度",
      before: priorityLabel(row.priority),
      input: priorityLabel(input.priority),
      latest:
        typeof latest?.priority === "string"
          ? priorityLabel(latest.priority)
          : undefined,
    });
  }
  if (!fields.length) return;
  return {
    id: row.id,
    beforeVersion: row.version,
    latestVersion: latest?.version,
    fields,
  };
}
