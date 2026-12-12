"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toSpreadsheetTsv } from "@/lib/tables/tabular-text";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { GridDensityButton } from "@/components/shared/grids/grid-density";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import type { GridAddress, GridRange } from "@/lib/tables/grid-geometry";
import {
  applyDesignValue as apply,
  designClipboardValue,
  prepareDesignPaste,
  type Row,
  type Column,
} from "../../lib/design-grid-paste";
import { useDesignGridView } from "./use-design-grid-view";
import { cn } from "@/lib/utils";
import { reviewElementId } from "../../lib/specification";

export type { Row, Column } from "../../lib/design-grid-paste";
export { DesignGridScope } from "./use-design-grid-view";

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
  const [editing, setEditing] = useState<{ path: string; text: string }>();
  const original = useRef<{ path: string; value: T[keyof T] } | null>(null);
  const [batchSize, setBatchSize] = useState(2);
  const [message, setMessage] = useState("");
  const {
    grid,
    drag,
    standard,
    setStandard,
    identity,
    shown,
    tableWidth,
    occupied,
    offsets,
    widthLimited,
    scrollable,
    container,
  } = useDesignGridView(path, columns, initiallyHidden);
  const rowIds = rows.map((row, at) => row.id ?? "unidentified:" + at);
  const byId = new Map(rowIds.map((id, at) => [id, rows[at]]));
  const byKey = new Map<string, Column<T>>(
    shown.map((column) => [column.key, column]),
  );
  const limit = bulkLimit ?? 100;
  const [pending, setPending] = useState<{
    identity: string;
    source: string;
    plan: ReturnType<typeof prepareDesignPaste<T>>;
  }>();
  const [clearBlanks, setClearBlanks] = useState(false);
  const restore = useRef<HTMLElement | null>(null);
  const stale =
    !!pending &&
    (readOnly ||
      identity !== pending.identity ||
      JSON.stringify(rows) !== pending.source);
  const preview = pending?.plan.preview(clearBlanks);
  const cells = useTableGrid<string, string>({
    rows: rowIds,
    columns: grid.visible,
    scope: JSON.stringify([identity, rowIds, readOnly]),
    regionRef: container,
    selectOnClick: readOnly,
    value: ({ id, column }) =>
      designClipboardValue(byId.get(id)!, byKey.get(column)!),
    onPasteCells: readOnly ? undefined : paste,
  });
  const focusCell = (at: number, offset: number) => {
    const row = rows[at],
      column = shown[offset];
    if (!row || !column) return;
    container.current
      ?.querySelector<HTMLElement>(
        '[data-grid-row="' +
          CSS.escape(rowIds[at]) +
          '"][data-grid-column="' +
          CSS.escape(column.key) +
          '"]',
      )
      ?.focus();
  };
  const activeId = selected ?? highlightedId;
  const active = rows.find((item) => item.id === activeId);
  const index = active ? rows.indexOf(active) : -1;
  const update = (at: number, row: T) =>
    onChange(rows.map((entry, index) => (index === at ? row : entry)));
  const reorder = (delta: number) => {
    if (index < 0 || index + delta < 0 || index + delta >= rows.length) return;
    const next = [...rows];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(next);
  };
  async function copy(content: string, success: string) {
    try {
      await navigator.clipboard.writeText(content);
      setMessage(success);
    } catch {
      setMessage("クリップボードへコピーできませんでした。");
    }
  }
  function copyRows(entries: T[]) {
    return copy(
      toSpreadsheetTsv(
        entries.map((row) =>
          shown.map((column) => designClipboardValue(row, column)),
        ),
      ),
      entries.length + "行をコピーしました。",
    );
  }

  function paste(
    text: string,
    current: GridAddress<string, string>,
    range?: GridRange<string, string>,
  ) {
    if (readOnly || pending) return;
    const row = byId.get(current.id);
    const column = byKey.get(current.column);
    if (!row || !column) return;
    if (
      editing &&
      (editing.path !== `${path}/${row.id}/${column.key}` ||
        editing.text !==
          String(row[column.key] ?? (column.type === "boolean" ? false : "")))
    ) {
      setMessage(
        "編集中のセルを確定または取り消してから範囲を貼り付けてください。",
      );
      return;
    }
    try {
      const plan = prepareDesignPaste({
        text,
        rows,
        columns: shown,
        current,
        range,
        create,
        limit,
      });
      setMessage("");
      if (plan.single) {
        const { at, column, value } = plan.single;
        const next = apply(rows[at], column, value);
        if (editCell) {
          setEditing({
            path: `${path}/${rows[at].id}/${column.key}`,
            text: String(next[column.key] ?? ""),
          });
        } else if (next[column.key] !== rows[at][column.key]) {
          update(at, next);
        }
        return;
      }
      const activeElement = document.activeElement;
      restore.current = editing
        ? (activeElement?.closest("td") ?? null)
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setEditing(undefined);
      setClearBlanks(false);
      setPending({ identity, source: JSON.stringify(rows), plan });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "貼り付け先を確認してください。",
      );
    }
  }
  function showDetails(row: T) {
    setSelected(row.id);
    if (row.id) onRowSelect?.(row.id);
  }

  return (
    <section
      className={cn(
        "grid min-w-0 items-start gap-3",
        !detailsBelow && "xl:grid-cols-[minmax(0,1fr)_auto]",
      )}
    >
      <div className="min-w-0 rounded-md border">
        <GridToolbar
          label={label + "の表示設定"}
          className="border-b bg-muted/35 p-2"
        >
          <h3 className="me-auto px-1 text-sm font-medium">
            {label}{" "}
            <span className="text-xs text-muted-foreground tabular-nums">
              {rows.length}件
            </span>
          </h3>
          <OrderedGridColumnSettings {...grid} widthLimited={widthLimited} />
          <GridDensityButton standard={standard} onChange={setStandard} />
          {bulkLimit && (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!rows.length || !shown.length}
                onClick={() => void copyRows(rows)}
              >
                表示列をコピー
              </Button>
              {active && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!shown.length}
                  onClick={() => void copyRows([active])}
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
              disabled={rows.length >= limit}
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
        </GridToolbar>
        {scrollable && (
          <p className="border-b px-3 py-1 text-end text-xs text-muted-foreground">
            表を左右にスクロール
          </p>
        )}
        {message && (
          <p className="px-3 py-2 text-xs" role="status">
            {message}
          </p>
        )}
        <GridContextMenu
          wrapGrid={(content) => (
            <GridColumnContextMenu {...grid}>{content}</GridColumnContextMenu>
          )}
          targetFrom={(element) => {
            if (
              element.closest("input,select,textarea,button,[contenteditable]")
            )
              return;
            const address = cells.getAddress(element);
            if (address)
              return {
                address,
                cell: element.closest<HTMLElement>("[data-grid-column]"),
                selected: !!element.closest("[data-grid-selected=true]"),
              };
          }}
          actions={({ address, selected, cell }) => (
            <>
              {!readOnly &&
                cell &&
                byKey.has(address.column) &&
                !byKey.get(address.column)?.displayOnly && (
                  <GridContextMenuItem
                    afterClose
                    onSelect={() => {
                      if (
                        !cell.isConnected ||
                        cell.dataset.gridRow !== address.id ||
                        cell.dataset.gridColumn !== address.column
                      )
                        return;
                      if (editCell) cell.click();
                      else
                        cell
                          .querySelector<HTMLElement>("input,select")
                          ?.focus();
                    }}
                  >
                    セルを編集
                  </GridContextMenuItem>
                )}
              <GridContextMenuItem
                onSelect={() =>
                  void copy(
                    cells.clipboardText(address, selected),
                    "コピーしました。",
                  )
                }
              >
                {selected ? "選択範囲をコピー" : "セルをコピー"}
              </GridContextMenuItem>
              <GridContextMenuItem
                afterClose
                onSelect={() => {
                  const row = byId.get(address.id);
                  if (row) showDetails(row);
                }}
              >
                行の詳細を表示
              </GridContextMenuItem>
            </>
          )}
        >
          <div
            {...cells.viewport}
            className="min-w-0 overflow-auto rounded-b-md [&_[data-grid-selected=true]]:bg-accent [&_[data-grid-selected=true]]:inset-ring [&_[data-grid-selected=true]]:inset-ring-ring"
            style={{ scrollPaddingInlineStart: occupied }}
          >
            <table
              aria-label={label}
              role="grid"
              aria-multiselectable
              aria-readonly={readOnly}
              className="table-fixed border-separate border-spacing-0 text-left text-sm"
              style={{ width: tableWidth }}
            >
              <thead className="bg-muted/15 text-xs text-muted-foreground">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-10 w-10 bg-muted p-2"
                  >
                    <span className="sr-only">対象行</span>
                  </th>
                  {grid.columns
                    .filter((column) => column.visible)
                    .map((column) => (
                      <th
                        key={column.id}
                        scope="col"
                        data-grid-column-header={column.id}
                        className={cn(
                          "relative bg-muted/60 p-2 pe-3 font-medium",
                          offsets.has(column.id) && "sticky z-10 bg-muted",
                        )}
                        style={{
                          width: grid.widths[column.id],
                          left: offsets.get(column.id),
                        }}
                        {...drag.target(column.id)}
                      >
                        <span
                          className="block truncate"
                          {...(column.canMove
                            ? drag.handle(column.id, column.label)
                            : {})}
                        >
                          {column.label}
                        </span>
                        <GridColumnResizeHandle
                          label={column.label}
                          width={grid.widths[column.id]}
                          autoSize
                          clamp={clampGridColumnWidth}
                          onPreview={(width) =>
                            grid.previewWidth(column.id, width)
                          }
                          onResize={(width) => grid.onWidth(column.id, width)}
                        />
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, at) => (
                  <tr
                    key={row.id ?? at}
                    id={
                      row.id ? reviewElementId(`${path}/${row.id}`) : undefined
                    }
                    tabIndex={row.id ? -1 : undefined}
                    className={cn(
                      "focus:outline focus:outline-ring",
                      (row.id === selected ||
                        (row.id && row.id === highlightedId)) &&
                        "bg-primary/5",
                    )}
                  >
                    <td className="sticky left-0 z-10 border-t bg-background p-1">
                      <Button
                        variant={row.id === activeId ? "secondary" : "ghost"}
                        size="icon-sm"
                        aria-label={`${row.name || at + 1}の詳細`}
                        aria-pressed={row.id === activeId}
                        onClick={() => showDetails(row)}
                      >
                        {at + 1}
                      </Button>
                    </td>
                    {shown.map((column, offset) => {
                      const value = row[column.key];
                      const cellPath = `${path}/${row.id}/${column.key}`;
                      const cellLabel = `${at + 1}行目 ${column.label}`;
                      const locked = readOnly || column.displayOnly;
                      const cell = cells.cell(rowIds[at], column.key);
                      const inEdit =
                        !locked && editCell && editing?.path === cellPath;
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
                          editorValue !==
                            String(
                              value ?? (column.type === "boolean" ? false : ""),
                            )
                        )
                          update(at, apply(row, column, editorValue));
                        setEditing(undefined);
                      };
                      const begin = () => {
                        cells.clear();
                        setEditing({
                          path: cellPath,
                          text: String(
                            value ?? (column.type === "boolean" ? false : ""),
                          ),
                        });
                      };
                      return (
                        <td
                          key={column.key}
                          id={reviewElementId(cellPath)}
                          {...cell}
                          aria-readonly={!!locked}
                          className={cn(
                            "border-l border-t p-1 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                            standard && "py-2",
                            offsets.has(column.key) &&
                              "sticky z-[1] bg-background",
                            (row.id === selected || row.id === highlightedId) &&
                              "bg-muted",
                          )}
                          style={{ left: offsets.get(column.key) }}
                          onClick={(event) => {
                            if (
                              event.defaultPrevented ||
                              event.shiftKey ||
                              event.metaKey ||
                              event.ctrlKey ||
                              event.altKey ||
                              locked ||
                              inEdit ||
                              (event.target instanceof Element &&
                                event.target.closest("input,select"))
                            )
                              return;
                            if (editCell) begin();
                            else
                              event.currentTarget
                                .querySelector<HTMLElement>("input,select")
                                ?.focus();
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
                              event.defaultPrevented ||
                              guardCellComposition(event) ||
                              event.altKey ||
                              event.ctrlKey ||
                              event.metaKey
                            )
                              return;
                            cell.onKeyDown(event);
                            if (event.defaultPrevented || readOnly) return;
                            if (!editCell) {
                              if (
                                !locked &&
                                event.target instanceof HTMLInputElement &&
                                event.target.type !== "checkbox" &&
                                (event.key === "Escape" ||
                                  event.key === "Enter")
                              ) {
                                event.preventDefault();
                                event.stopPropagation();
                                const start = original.current;
                                if (
                                  event.key === "Escape" &&
                                  start?.path === cellPath &&
                                  start.value !== value
                                )
                                  update(at, {
                                    ...row,
                                    [column.key]: start.value,
                                  });
                                focusCell(at, offset);
                                return;
                              }
                              if (
                                !locked &&
                                event.target === event.currentTarget &&
                                (event.key === "Enter" || event.key === "F2")
                              ) {
                                event.preventDefault();
                                event.currentTarget
                                  .querySelector<HTMLElement>("input,select")
                                  ?.focus();
                              }
                              return;
                            }
                            const next =
                              at * shown.length +
                              offset +
                              (event.shiftKey ? -1 : 1);
                            if (
                              event.key === "Enter" ||
                              (event.key === "F2" && !inEdit)
                            ) {
                              event.preventDefault();
                              if (locked) return;
                              if (inEdit) {
                                focusCell(at, offset);
                                finish();
                              } else begin();
                            } else if (event.key === "Escape" && inEdit) {
                              event.preventDefault();
                              event.stopPropagation();
                              focusCell(at, offset);
                              finish(true);
                            } else if (
                              event.key === "Tab" &&
                              next >= 0 &&
                              next < rows.length * shown.length
                            ) {
                              event.preventDefault();
                              focusCell(
                                Math.floor(next / shown.length),
                                next % shown.length,
                              );
                            }
                          }}
                          onPaste={(event) => {
                            if (
                              readOnly ||
                              !(
                                event.target instanceof HTMLInputElement ||
                                event.target instanceof HTMLSelectElement
                              )
                            )
                              return;
                            const text =
                              event.clipboardData.getData("text/plain");
                            if (
                              !/[\t\r\n]/.test(text) &&
                              column.type !== "boolean" &&
                              !column.choices
                            )
                              return;
                            event.preventDefault();
                            event.stopPropagation();
                            paste(text, { id: rowIds[at], column: column.key });
                          }}
                        >
                          {locked || (editCell && !inEdit) ? (
                            <span
                              className="block min-w-0 wrap-anywhere p-1"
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
                              data-grid-fit-value=""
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
                              data-grid-fit-value=""
                              className="h-8 border-transparent bg-transparent shadow-none focus-visible:border-input"
                              type={
                                column.type === "number" ? "number" : "text"
                              }
                              onFocus={() => {
                                if (!editCell)
                                  original.current = { path: cellPath, value };
                              }}
                              onBlur={() => {
                                original.current = null;
                              }}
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
          </div>
        </GridContextMenu>
        <GridPastePreview
          rows={preview?.changes}
          description={
            label + "の下書きだけを変更します。設計書は別途保存してください。"
          }
          applyLabel="下書きに反映"
          approveDisabled={stale || !preview?.updated}
          options={
            pending?.plan.hasBlanks && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={clearBlanks}
                  onChange={(event) => setClearBlanks(event.target.checked)}
                />
                空欄で既存の値を消去する
              </label>
            )
          }
          feedback={
            stale ? (
              <p role="alert">
                表示や内容が変わりました。貼り付けをやり直してください。
              </p>
            ) : !preview?.updated ? (
              <p role="status">
                反映できる変更がないか、入力に誤りがあります。
              </p>
            ) : undefined
          }
          onClose={() => setPending(undefined)}
          restoreFocus={() => {
            if (restore.current?.isConnected) restore.current.focus();
            else
              container.current
                ?.querySelector<HTMLElement>('[data-grid-column][tabindex="0"]')
                ?.focus();
          }}
          onApply={() => {
            if (stale || !preview?.updated) return;
            onChange(preview.updated);
            setPending(undefined);
            setMessage("下書きに反映しました。設計書は未保存です。");
          }}
        />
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
