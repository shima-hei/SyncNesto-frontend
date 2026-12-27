import type {
  TestDesignBulkRenameResult,
  TestDesignRename,
  TestDesignSummary,
} from "@/lib/api/generated/model";

export type TitleChange = { row: TestDesignSummary; values: { title: string } };

export function renameInput({ row, values }: TitleChange): TestDesignRename {
  return { id: row.id, version: row.version, name: values.title };
}

// 確認した順序と版に合わない応答を、保存完了や未処理に読み替えない。
export function matchesRenameResult(
  projectId: number,
  changes: TestDesignRename[],
  result: TestDesignBulkRenameResult,
) {
  if (
    result.project_id !== projectId ||
    !Array.isArray(result.saved) ||
    !changes.length
  )
    return false;
  const next = changes[result.saved.length];
  if (
    result.failed
      ? !next || result.failed.id !== next.id || !result.failed.code
      : result.saved.length !== changes.length
  )
    return false;
  return result.saved.every((row, i) => {
    const target = changes[i];
    return (
      target &&
      row.id === target.id &&
      row.version === target.version + 1 &&
      row.name === target.name
    );
  });
}

export function compareRenames(
  projectId: number,
  changes: TestDesignRename[],
  latest: TestDesignSummary[],
) {
  const rows = new Map(
    latest
      .filter((row) => row.project_id === projectId)
      .map((row) => [row.id, row]),
  );
  const saved: number[] = [],
    same: number[] = [],
    conflict: number[] = [];
  for (const { id, version, name } of changes) {
    const current = rows.get(id);
    if (!current || current.version < version) return;
    if (current.version === version + 1 && current.name === name)
      saved.push(id);
    else if (current.version === version) same.push(id);
    else conflict.push(id);
  }
  const group = (label: string, ids: number[]) =>
    ids.length
      ? label +
        " " +
        ids.length +
        "件（" +
        ids.map((id) => "#" + id).join("、") +
        "）"
      : "";
  return [
    group("名称と版が一致", saved),
    group("変更前と同じ版", same),
    group("別の更新あり", conflict),
  ]
    .filter(Boolean)
    .join(" · ");
}
