"use client";

import { useState, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseTsv, toTsv } from "@/features/test-designs/lib/clipboard";
import { cn } from "@/lib/utils";
import { reviewElementId } from "../../lib/specification";

export type Row = { id?: string; name?: string };
export type Column<T> = {
  key: keyof T & string;
  label: string;
  choices?: readonly (readonly [string, string])[];
  type?: "text" | "number" | "boolean";
  nullable?: boolean;
  emptyLabel?: string;
  format?: (row: T) => string;
  displayOnly?: boolean;
};

export function DesignGrid<T extends Row>({
  rows,
  onChange,
  create,
  columns,
  path,
  label,
  readOnly,
  onReview,
  details,
  bulkLimit,
  initiallyHidden = [],
  editCell = false,
  highlightedId,
  onRowSelect,
  detailsBelow = false,
}: {
  rows: T[];
  onChange: (rows: T[]) => void;
  create: () => T;
  columns: Column<T>[];
  path: string;
  label: string;
  readOnly: boolean;
  onReview?: (path: string) => void;
  details?: (row: T, update: (value: T) => void) => ReactNode;
  bulkLimit?: number;
  initiallyHidden?: (keyof T & string)[];
  editCell?: boolean;
  highlightedId?: string;
  onRowSelect?: (id: string) => void;
  detailsBelow?: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const [cellFocus, setCellFocus] = useState<string>();
  const [editing, setEditing] = useState<{ path: string; text: string }>();
  const [hidden, setHidden] = useState<string[]>(initiallyHidden);
  const [batchSize, setBatchSize] = useState(2);
  const [message, setMessage] = useState("");
  const shown = columns.filter((column) => !hidden.includes(column.key));
  const firstCell =
    rows.length && shown.length
      ? `${path}/${rows[0].id}/${shown[0].key}`
      : undefined;
  const cellPosition =
    cellFocus &&
    shown.some((column) => cellFocus.endsWith(`/${column.key}`)) &&
    rows.some((row) => cellFocus.startsWith(`${path}/${row.id}/`))
      ? cellFocus
      : firstCell;
  const focusCell = (at: number, offset: number) => {
    const row = rows[at];
    const column = shown[offset];
    if (!row || !column) return false;
    document
      .getElementById(reviewElementId(`${path}/${row.id}/${column.key}`))
      ?.focus();
    return true;
  };
  const activeId = selected ?? highlightedId;
  const active = rows.find((item) => item.id === activeId);
  const index = active ? rows.indexOf(active) : -1;
  const apply = (row: T, column: Column<T>, value: string): T => ({
    ...row,
    [column.key]:
      column.nullable && value === ""
        ? null
        : column.type === "boolean"
          ? /^(true|1|yes|はい|必須)$/i.test(value.trim())
          : column.type === "number"
            ? value === ""
              ? null
              : Number(value)
            : value,
  });
  const update = (at: number, row: T) =>
    onChange(rows.map((entry, index) => (index === at ? row : entry)));
  const reorder = (delta: number) => {
    if (index < 0 || index + delta < 0 || index + delta >= rows.length) return;
    const next = [...rows];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(next);
  };
  async function copy(entries: T[]) {
    try {
      const content = toTsv(
        entries.map((row) =>
          shown.map(({ key, format }) => {
            const value = format ? format(row) : String(row[key] ?? "");
            return { value: /^[=+@-]/.test(value) ? `'${value}` : value };
          }),
        ),
      );
      await navigator.clipboard.writeText(content);
      setMessage(`${entries.length}行をコピーしました。`);
    } catch {
      setMessage("クリップボードへコピーできませんでした。");
    }
  }

  function paste(text: string, at: number, offset: number) {
    const table = text.length <= 500_000 ? parseTsv(text) : [];
    if (
      !table.length ||
      table.length > 100 ||
      at + table.length > (bulkLimit ?? 250)
    ) {
      setMessage("貼り付ける行数または内容の上限を超えています。");
      return;
    }
    const next = [...rows];
    for (const [line, cells] of table.entries()) {
      let row = next[at + line] ?? create();
      for (const [index, raw] of cells.entries()) {
        const column = shown[offset + index];
        if (!column) {
          setMessage("貼り付け先の表示列を確認してください。");
          return;
        }
        if (column.displayOnly) continue;
        const value = raw.replace(/^'(?=[=+@-])/, "");
        if (column.choices && !column.nullable && !value) continue;
        const option = column.choices?.find(
          ([key, label]) => key === value || label === value,
        );
        if (
          (column.choices && value !== "" && !option) ||
          (column.type === "number" &&
            value !== "" &&
            (!/^\d+$/.test(value.trim()) ||
              !Number.isSafeInteger(Number(value)))) ||
          (column.type === "boolean" &&
            !/^(true|false|1|0|yes|no|はい|いいえ|必須|任意)$/i.test(
              value.trim(),
            ))
        ) {
          setMessage(
            `${line + 1}行目の「${column.label}」の値を確認してください。`,
          );
          return;
        }
        row = apply(row, column, option?.[0] ?? value);
      }
      next[at + line] = row;
    }
    onChange(next);
    setMessage(`${table.length}行を貼り付けました。`);
  }

  return (
    <section
      className={cn(
        "grid min-w-0 items-start gap-3",
        !detailsBelow && "xl:grid-cols-[minmax(0,1fr)_auto]",
      )}
    >
      <div className="min-w-0 overflow-auto rounded-md border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/35 p-2">
          <h3 className="px-1 text-sm font-medium">{label}</h3>
          <details className="relative z-10 text-xs">
            <summary className="cursor-pointer">列の表示</summary>
            <div className="absolute right-0 z-10 w-max space-y-1 rounded-md border bg-popover p-2">
              {columns.map((column) => (
                <label className="flex items-center gap-2" key={column.key}>
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={!hidden.includes(column.key)}
                    onChange={(event) =>
                      setHidden((previous) =>
                        event.target.checked
                          ? previous.filter((name) => name !== column.key)
                          : [...previous, column.key],
                      )
                    }
                  />
                  {column.label}
                </label>
              ))}
            </div>
          </details>
          {bulkLimit && (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!rows.length || !shown.length}
                onClick={() => void copy(rows)}
              >
                表示列をコピー
              </Button>
              {active && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!shown.length}
                  onClick={() => void copy([active])}
                >
                  選択行をコピー
                </Button>
              )}
              {!readOnly && (
                <>
                  <Input
                    type="number"
                    aria-label="追加行数"
                    min={1}
                    max={100}
                    value={batchSize || ""}
                    className="h-8 w-16"
                    onChange={(event) =>
                      setBatchSize(Number(event.target.value))
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      !Number.isInteger(batchSize) ||
                      batchSize < 1 ||
                      batchSize > 100 ||
                      rows.length + batchSize > bulkLimit
                    }
                    onClick={() => {
                      const added = Array.from({ length: batchSize }, create);
                      onChange([...rows, ...added]);
                      setSelected(added[0]?.id);
                    }}
                  >
                    複数行を追加
                  </Button>
                </>
              )}
            </div>
          )}
          {!readOnly && (
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLimit !== undefined && rows.length >= bulkLimit}
              onClick={() => {
                const item = create();
                onChange([...rows, item]);
                setSelected(item.id);
              }}
            >
              <PlusIcon />
              {label}を追加
            </Button>
          )}
        </div>
        {message && (
          <p className="px-3 py-2 text-xs" role="status">
            {message}
          </p>
        )}
        <table
          className="w-full min-w-[27rem] table-fixed text-left text-sm"
          style={
            bulkLimit || detailsBelow
              ? { minWidth: Math.max(432, shown.length * 118 + 44) }
              : undefined
          }
        >
          <thead className="border-b bg-muted/15 text-xs text-muted-foreground">
            <tr>
              <th className="w-10 p-2">
                <span className="sr-only">対象行</span>
              </th>
              {shown.map((column) => (
                <th key={column.key} scope="col" className="p-2 font-medium">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, at) => (
              <tr
                key={row.id ?? at}
                id={row.id ? reviewElementId(`${path}/${row.id}`) : undefined}
                tabIndex={row.id ? -1 : undefined}
                className={cn(
                  "focus:outline focus:outline-ring",
                  (row.id === selected ||
                    (row.id && row.id === highlightedId)) &&
                    "bg-primary/5",
                )}
              >
                <td className="p-1">
                  <Button
                    variant={row.id === activeId ? "secondary" : "ghost"}
                    size="icon-sm"
                    aria-label={`${row.name || at + 1}の詳細`}
                    aria-pressed={row.id === activeId}
                    onClick={() => {
                      setSelected(row.id);
                      if (row.id) onRowSelect?.(row.id);
                    }}
                  >
                    {at + 1}
                  </Button>
                </td>
                {shown.map((column, offset) => {
                  const value = row[column.key];
                  const cellPath = `${path}/${row.id}/${column.key}`;
                  const cellLabel = `${at + 1}行目 ${column.label}`;
                  const locked = readOnly || column.displayOnly;
                  const inEdit = editCell && editing?.path === cellPath;
                  const editorValue = inEdit
                    ? editing.text
                    : String(value ?? "");
                  const change = (next: string) => {
                    if (inEdit) setEditing({ path: cellPath, text: next });
                    else update(at, apply(row, column, next));
                  };
                  const finish = (cancel = false) => {
                    if (
                      inEdit &&
                      !cancel &&
                      editorValue !== String(value ?? "")
                    )
                      update(at, apply(row, column, editorValue));
                    setEditing(undefined);
                  };
                  const begin = () =>
                    setEditing({
                      path: cellPath,
                      text: String(
                        value ?? (column.type === "boolean" ? false : ""),
                      ),
                    });
                  return (
                    <td
                      key={column.key}
                      id={reviewElementId(cellPath)}
                      tabIndex={
                        editCell && !readOnly && cellPosition === cellPath
                          ? 0
                          : -1
                      }
                      className="border-l p-1 text-sm focus:outline-ring"
                      onFocus={() => {
                        if (editCell && !readOnly) setCellFocus(cellPath);
                      }}
                      onDoubleClick={() => {
                        if (editCell && !locked && !inEdit) begin();
                      }}
                      onBlur={(event) => {
                        if (
                          inEdit &&
                          !event.currentTarget.contains(event.relatedTarget)
                        )
                          finish();
                      }}
                      onKeyDown={(event) => {
                        if (
                          !editCell ||
                          readOnly ||
                          event.nativeEvent.isComposing ||
                          event.defaultPrevented
                        )
                          return;
                        const offsetForTab =
                          at * shown.length +
                          offset +
                          (event.shiftKey ? -1 : 1);
                        if (event.key === "Enter") {
                          event.preventDefault();
                          if (locked) return;
                          if (inEdit) {
                            focusCell(at, offset);
                            finish();
                          } else begin();
                        } else if (event.key === "Escape" && inEdit) {
                          event.preventDefault();
                          focusCell(at, offset);
                          finish(true);
                        } else if (
                          event.key === "Tab" &&
                          offsetForTab >= 0 &&
                          offsetForTab < rows.length * shown.length
                        ) {
                          event.preventDefault();
                          if (inEdit) finish();
                          focusCell(
                            Math.floor(offsetForTab / shown.length),
                            offsetForTab % shown.length,
                          );
                        } else if (
                          !inEdit &&
                          event.target === event.currentTarget
                        ) {
                          const move = {
                            ArrowLeft: [0, -1],
                            ArrowRight: [0, 1],
                            ArrowUp: [-1, 0],
                            ArrowDown: [1, 0],
                          }[event.key];
                          if (move && focusCell(at + move[0], offset + move[1]))
                            event.preventDefault();
                        }
                      }}
                      onPaste={(event) => {
                        if (readOnly) return;
                        const text = event.clipboardData.getData("text/plain");
                        if (!/[\t\n]/.test(text)) return;
                        event.preventDefault();
                        if (inEdit) setEditing(undefined);
                        if (bulkLimit) {
                          paste(text, at, offset);
                          return;
                        }
                        const previous = [...rows];
                        const pasted = text
                          .replace(/\r/g, "")
                          .replace(/\n$/, "")
                          .split("\n")
                          .slice(0, 100);
                        pasted.forEach((line, index) => {
                          const destination = at + index;
                          const item = previous[destination] ?? create();
                          previous[destination] = line
                            .split("\t")
                            .reduce((current, entry, colIndex) => {
                              const target = shown[offset + colIndex];
                              if (
                                !target ||
                                target.displayOnly ||
                                (target.choices &&
                                  !target.choices.some(
                                    ([key]) => key === entry,
                                  ) &&
                                  entry !== "")
                              )
                                return current;
                              return apply(current, target, entry);
                            }, item);
                        });
                        onChange(previous);
                      }}
                    >
                      {locked || (editCell && !inEdit) ? (
                        <span
                          className="block min-w-0 break-words p-1"
                          title={column.format?.(row)}
                        >
                          {column.format
                            ? column.format(row)
                            : column.type === "boolean"
                              ? value
                                ? "はい"
                                : "いいえ"
                              : (column.choices?.find(
                                  ([key]) => key === value,
                                )?.[1] ??
                                String(
                                  value == null || value === ""
                                    ? (column.emptyLabel ?? "")
                                    : value,
                                ))}
                        </span>
                      ) : column.type === "boolean" ? (
                        <input
                          className="ml-2 accent-primary"
                          type="checkbox"
                          autoFocus={inEdit}
                          aria-label={cellLabel}
                          checked={
                            inEdit ? editorValue === "true" : Boolean(value)
                          }
                          onChange={(event) =>
                            change(String(event.target.checked))
                          }
                        />
                      ) : column.choices ? (
                        <select
                          className="h-8 w-full min-w-0 rounded bg-transparent px-1"
                          autoFocus={inEdit}
                          aria-label={cellLabel}
                          value={editorValue}
                          onChange={(event) => change(event.target.value)}
                        >
                          <option value="">未設定</option>
                          {column.choices.map(([key, title]) => (
                            <option value={key} key={key}>
                              {title}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          className="h-8 border-transparent bg-transparent shadow-none focus-visible:border-input"
                          type={column.type === "number" ? "number" : "text"}
                          autoFocus={inEdit}
                          aria-label={cellLabel}
                          value={editorValue}
                          onChange={(event) => change(event.target.value)}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-3 text-sm text-muted-foreground">
            登録済みの項目はありません。
          </p>
        )}
      </div>
      {active && (
        <aside
          className={cn(
            "w-full space-y-3 rounded-md border p-3",
            !detailsBelow && "xl:w-64",
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <h4 className="truncate text-sm font-semibold">
              {active.name || `${index + 1}行目`}
            </h4>
            {!readOnly && (
              <div className="flex">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="上へ移動"
                  disabled={!index}
                  onClick={() => reorder(-1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="下へ移動"
                  disabled={index === rows.length - 1}
                  onClick={() => reorder(1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="項目を削除"
                  onClick={() => {
                    onChange(rows.filter((_, at) => at !== index));
                    setSelected(undefined);
                  }}
                >
                  <Trash2Icon />
                </Button>
              </div>
            )}
          </div>
          {details?.(active, (value) => update(index, value))}
          {onReview && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onReview(`${path}/${active.id}/name`)}
            >
              項目に指摘を追加
            </Button>
          )}
        </aside>
      )}
    </section>
  );
}
