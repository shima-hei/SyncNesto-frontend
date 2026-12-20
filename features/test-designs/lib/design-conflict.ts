import type { GridConflict } from "@/lib/tables/grid-conflict";
import { itemColumns, type Design } from "./design";

type Field = GridConflict["fields"][number];
type Row = { id: string; position?: number };

// 表の並べ替えや選択行の再作成後も、同じ項目・同じマトリクスのセルで比較する。
export function compareDesignEdits(
  saved: Design,
  input: Design,
  latest: Design,
  baseAvailable: boolean,
): GridConflict {
  const before = baseAvailable ? saved : undefined;
  const fields: Field[] = [];
  const result = {
    id: saved.id,
    beforeVersion: saved.version,
    latestVersion: latest.version,
    fields,
  };
  const add = (
    label: string,
    start: string | undefined,
    local: string,
    current: string,
  ) => {
    if (local === current && (!baseAvailable || start === local)) return;
    fields.push({
      label,
      before: start === undefined ? "記録なし" : start || "（空欄）",
      input: local || "（空欄）",
      latest: current || "（空欄）",
    });
  };
  add("設計書名", before?.name, input.name, latest.name);
  add(
    "説明",
    before && (before.description ?? ""),
    input.description ?? "",
    latest.description ?? "",
  );

  const versions = [before, input, latest];
  const names = new Map<string, string>(itemColumns);
  for (const d of versions) {
    if (!d) continue;
    for (const t of d.pattern_tables ?? []) names.set(t.id, t.name);
    for (const row of d.columns) names.set(row.key, row.label);
    for (const row of d.items) names.set(row.id, row.code);
    for (const row of [...d.factors, ...d.levels, ...(d.expected_values ?? [])])
      names.set(row.id, row.name);
    for (const row of d.patterns)
      names.set(
        row.id,
        [row.table_id && names.get(row.table_id), row.code]
          .filter(Boolean)
          .join(" / "),
      );
  }
  const name = (id?: string | null) => (id ? (names.get(id) ?? id) : "未設定");
  function rows<T extends Row>(
    list: (d: Design) => readonly T[],
    label: (row: T) => string,
    value: (row: T) => string,
    key: (row: T) => string = (row) => row.id,
    absent = "該当なし",
  ) {
    const grouped = new Map<string, T[]>();
    versions.forEach((d, index) => {
      if (!d) return;
      for (const row of list(d)) {
        const id = key(row);
        const group = grouped.get(id) ?? [];
        group[index] = row;
        grouped.set(id, group);
      }
    });
    const describe = (row?: T) => (row ? value(row) : absent);
    for (const [original, local, current] of grouped.values()) {
      const start = baseAvailable ? describe(original) : undefined;
      const a = describe(local);
      const b = describe(current);
      if (a !== b || (baseAvailable && a !== start))
        add(label(local ?? current ?? original), start, a, b);
    }
  }
  rows(
    (d) => d.expected_selections ?? [],
    (r) => `期待値 · ${name(r.pattern_id)} · ${name(r.expected_value_id)}`,
    () => "選択あり",
    (r) => r.pattern_id + ":" + r.expected_value_id,
    "選択なし",
  );
  rows(
    (d) => d.values,
    (r) => `水準 · ${name(r.pattern_id)} · ${name(r.factor_id)}`,
    (r) => name(r.level_id),
    (r) => r.pattern_id + ":" + r.factor_id,
    "未設定",
  );
  const position = (row: Row) => `${(row.position ?? 0) + 1}番目`;
  rows(
    (d) => d.items,
    (r) => "テスト項目 · " + r.code,
    (r) => {
      if (r.is_spacer) return position(r) + " · 区切り行";
      const parts = [position(r)];
      for (const [key, label] of itemColumns)
        if (r[key]) parts.push(label + "　" + r[key]);
      if (r.pattern_table_id)
        parts.push("パターン表　" + name(r.pattern_table_id));
      for (const [key, value] of Object.entries(r.custom_values ?? {}))
        if (value) parts.push(name(key) + "　" + value);
      return parts.join("\n");
    },
  );
  rows(
    (d) => d.pattern_tables ?? [],
    (r) => "パターン表 · " + r.name,
    (r) => position(r) + " · " + r.name,
  );
  rows(
    (d) => d.columns,
    (r) => "追加列 · " + r.label,
    (r) => position(r) + " · " + r.label,
  );
  rows(
    (d) => d.factors,
    (r) => "因子 · " + r.name,
    (r) => [position(r), name(r.table_id), r.name].join(" · "),
  );
  rows(
    (d) => d.levels,
    (r) => "水準 · " + r.name,
    (r) => [position(r), name(r.factor_id), r.name].join(" · "),
  );
  rows(
    (d) => d.expected_values ?? [],
    (r) => "期待値 · " + r.name,
    (r) => [position(r), name(r.table_id), r.name].join(" · "),
  );
  rows(
    (d) => d.patterns,
    (r) => "組み合わせ · " + name(r.id),
    (r) =>
      [
        position(r),
        name(r.table_id),
        r.code,
        r.enabled === false ? "無効" : "有効",
        r.description && "説明　" + r.description,
        r.notes && "備考　" + r.notes,
      ]
        .filter(Boolean)
        .join("\n"),
  );
  rows(
    (d) => d.links,
    (r) => "関連付け · " + name(r.item_id),
    (r) => name(r.pattern_id),
  );
  const target = (key: string) =>
    key
      .split(":")
      .map((k) => names.get(k) ?? k)
      .join(" / ");
  for (const key of ["widths", "heights"] as const) {
    rows(
      (d) =>
        Object.entries(d.layout[key] ?? {}).map(([id, size]) => ({ id, size })),
      (r) => (key === "widths" ? "列幅" : "行高") + " · " + target(r.id),
      (r) => r.size + " px",
    );
  }
  rows(
    (d) =>
      Object.entries(d.layout.cells ?? {}).map(([id, style]) => ({
        id,
        style,
      })),
    (r) => "書式 · " + target(r.id),
    ({ style }) =>
      [
        style.bold ? "太字" : "標準",
        style.align === "center"
          ? "中央"
          : style.align === "right"
            ? "右揃え"
            : "左揃え",
        "文字色 " + (style.color || "既定"),
        "背景色 " + (style.background || "既定"),
      ].join(" · "),
  );
  return result;
}
