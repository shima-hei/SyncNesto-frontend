"use client";

import { useState } from "react";

export function useGridRowSelection<Row>({
  rows,
  scope,
  onSelectRows,
  persisted,
}: {
  rows: readonly Row[];
  scope: string;
  onSelectRows?: () => void;
  persisted?: { ids: readonly Row[]; onChange: (ids: Row[]) => void };
}) {
  const [selection, setSelection] = useState<{
    scope: string;
    checked: Set<Row>;
    anchor?: Row;
  }>();
  const checked =
    selection?.scope === scope ? selection.checked : new Set(persisted?.ids);
  const anchor = selection?.scope === scope ? selection.anchor : undefined;
  const selected = rows.filter((id) => checked.has(id));
  const hasAll = rows.length > 0 && selected.length === rows.length;
  function setChecked(next: Set<Row>, anchor?: Row) {
    setSelection({ scope, checked: next, anchor });
    persisted?.onChange([...next]);
  }
  function clear() {
    setChecked(new Set());
  }
  function selectAll(value: boolean) {
    if (value) onSelectRows?.();
    setChecked(value ? new Set(rows) : new Set());
  }
  function toggle(id: Row, value: boolean, extend: boolean) {
    const index = rows.indexOf(id);
    if (index < 0) return;
    const anchorIndex = anchor === undefined ? -1 : rows.indexOf(anchor);
    const targets =
      extend && anchorIndex >= 0
        ? rows.slice(
            Math.min(index, anchorIndex),
            Math.max(index, anchorIndex) + 1,
          )
        : [id];
    const next = new Set(checked);
    targets.forEach((target) =>
      value ? next.add(target) : next.delete(target),
    );
    if (next.size) onSelectRows?.();
    setChecked(next, extend && anchorIndex >= 0 ? anchor : id);
  }
  function restore(ids: readonly Row[]) {
    const visible = new Set(rows);
    setChecked(new Set(ids.filter((id) => visible.has(id))));
  }
  return { checked, selected, hasAll, clear, selectAll, toggle, restore };
}
