"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { ViewScope } from "@/hooks/use-project-view-preference";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  orderList,
  parseListOrder,
  type ListOrder,
} from "@/lib/tables/list-order";
import { ListOrderControl } from "./list-order-control";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { planGridPaste } from "@/lib/tables/grid-paste";
import { cn } from "@/lib/utils";
import { ClickableTableRow } from "@/components/shared/tables/clickable-table-row";
import { TableEmptyRow } from "@/components/shared/tables/table-empty-row";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GridColumnContextMenu } from "./grid-column-context-menu";
import { GridColumnResizeHandle } from "./grid-column-resize-handle";
import { GridContextMenu, GridContextMenuItem } from "./grid-context-menu";
import { GridDensityButton, useGridDensity } from "./grid-density";
import { GridToolbar } from "./grid-toolbar";
import { OrderedGridColumnSettings } from "./ordered-grid-column-settings";
import { useGridColumnDrag } from "./use-grid-column-drag";
import { useTableGrid, type GridValue } from "./use-table-grid";

type EntityListRowProps = HTMLAttributes<HTMLTableRowElement> & {
  [key: `data-${string}`]: string | number | undefined;
};

export type EntityListPaste<Column extends string> = {
  cells: ReturnType<typeof planGridPaste<number, Column>>;
  restoreFocus: () => void;
};

export function EntityListTable<
  Row extends { id: number },
  Column extends string,
>({
  projectId,
  preference,
  label,
  columns,
  identifier,
  title,
  pinnable = title,
  rows: originalRows,
  localOrder,
  serverOrder,
  getHref,
  renderCell,
  getRowProps,
  clipboardValue,
  onPaste,
  onNavigate,
  rowActions,
  actionLabel = "操作",
  actionWidth = 88,
  emptyMessage,
}: {
  projectId: ViewScope;
  preference: string;
  label: string;
  columns: GridColumns<Column>;
  identifier: Column;
  title: Column;
  pinnable?: Column;
  rows: readonly Row[];
  localOrder?: {
    scope: "page" | "all";
    fields: readonly { key: Column; read: (row: Row) => string | number }[];
  };
  serverOrder?: ListOrder;
  getHref: (row: Row) => string;
  renderCell: (
    row: Row,
    column: Column,
    moveByTab: (backward: boolean) => void,
  ) => ReactNode;
  getRowProps?: (row: Row) => EntityListRowProps;
  clipboardValue?: (row: Row, column: Column) => GridValue;
  onPaste?: (paste: EntityListPaste<Column>) => void;
  onNavigate?: (row: Row) => void;
  rowActions?: (row: Row) => ReactNode;
  actionLabel?: string;
  actionWidth?: number;
  emptyMessage: string;
}) {
  const grid = useOrderedGridColumns(
    projectId,
    preference,
    columns,
    identifier,
    pinnable,
  );
  const [standard, setStandard] = useGridDensity(projectId, preference);
  const [sort, setSort] = useUrlFilterState("listSort", "");
  const order = localOrder
    ? parseListOrder(sort, localOrder.fields)
    : serverOrder;
  const rows = localOrder
    ? orderList(originalRows, localOrder.fields, order)
    : originalRows;
  const drag = useGridColumnDrag(grid.moveColumn);
  const contentRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState(0);
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => setViewport(content.clientWidth);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  const fixed = grid.columns.filter((column) => column.fixed && column.visible);
  const offsets = new Map<Column, number>();
  let occupied = 0;
  for (const column of fixed) {
    const width = grid.widths[column.id];
    if (occupied + width > viewport - 120) break;
    offsets.set(column.id, occupied);
    occupied += width;
  }
  const actionsWidth = rowActions ? actionWidth : 0;
  const totalWidth = grid.visible.reduce(
    (sum, id) => sum + grid.widths[id],
    actionsWidth,
  );
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const rowIds = clipboardValue ? rows.map(({ id }) => id) : [];
  const cells = useTableGrid({
    rows: rowIds,
    columns: grid.visible,
    regionRef: contentRef,
    selectOnClick: false,
    scope: JSON.stringify([projectId, preference, rowIds, grid.visible]),
    value: ({ id, column }) => {
      const row = byId.get(String(id));
      return row && clipboardValue?.(row, column);
    },
    onPasteCells:
      onPaste &&
      ((text, address, range) => {
        try {
          if (contentRef.current?.querySelector("[data-grid-title-input]")) {
            toast.error("編集中の名称を保存または取り消してください。");
            return;
          }
          const planned = planGridPaste(
            text,
            rowIds,
            grid.visible,
            address,
            range,
            true,
          );
          onPaste({ cells: planned, restoreFocus: cells.restorePasteFocus });
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : "貼り付け内容を確認できませんでした。",
          );
        }
      }),
  });
  const cellPosition = (id: Column): CSSProperties => ({
    left: offsets.get(id),
    width: grid.widths[id],
  });

  return (
    <div className="grid min-w-0 gap-2">
      <GridToolbar label={label + "の表示設定"}>
        {localOrder?.scope === "all" && (
          <span
            className="text-sm tabular-nums text-muted-foreground"
            role="status"
          >
            {rows.length}件
          </span>
        )}
        {localOrder && (
          <ListOrderControl
            allowDefault
            pageOnly={localOrder.scope === "page"}
            fields={localOrder.fields.map(({ key }) => ({
              key,
              label: columns[key].label,
            }))}
            onChange={setSort}
            order={order}
          />
        )}
        <OrderedGridColumnSettings
          {...grid}
          widthLimited={offsets.size !== fixed.length}
        />
        <GridDensityButton standard={standard} onChange={setStandard} />
      </GridToolbar>
      <GridContextMenu
        wrapGrid={(content) => (
          <GridColumnContextMenu {...grid}>{content}</GridColumnContextMenu>
        )}
        targetFrom={(element) => {
          if (
            element.closest(
              "input,textarea,button,select,[contenteditable],a[data-grid-native-selection]",
            )
          )
            return;
          const elementRow = element.closest<HTMLElement>(
            "[data-entity-list-id]",
          );
          const row =
            elementRow && byId.get(elementRow.dataset.entityListId ?? "");
          if (row)
            return {
              row,
              rename:
                element
                  .closest("[data-grid-column]")
                  ?.getAttribute("data-grid-column") === title
                  ? element
                      .closest("[data-grid-column]")
                      ?.querySelector<HTMLButtonElement>(
                        "[data-grid-title-edit]",
                      )
                  : undefined,
              address: clipboardValue ? cells.getAddress(element) : undefined,
              selected: element.closest("[data-grid-selected=true]") !== null,
            };
        }}
        actions={({ row, address, selected, rename }) => (
          <>
            <GridContextMenuItem asChild>
              <Link href={getHref(row)} onNavigate={() => onNavigate?.(row)}>
                詳細を開く
              </Link>
            </GridContextMenuItem>
            {rename && (
              <GridContextMenuItem afterClose onSelect={() => rename.click()}>
                名称を変更
              </GridContextMenuItem>
            )}
            {address && (
              <GridContextMenuItem
                onSelect={() => {
                  void navigator.clipboard
                    .writeText(cells.clipboardText(address, selected))
                    .catch(() => toast.error("コピーできませんでした"));
                }}
              >
                {selected ? "選択範囲をコピー" : "セルをコピー"}
              </GridContextMenuItem>
            )}
          </>
        )}
      >
        <div
          ref={contentRef}
          className="min-w-0 rounded-md border [&>[data-slot=table-container]]:scroll-ps-(--entity-fixed-width) [&_[data-grid-selected=true]]:bg-accent"
          style={
            {
              "--entity-fixed-width": `${occupied}px`,
              "--entity-title-width": viewport
                ? `calc(${viewport - (offsets.get(title) ?? occupied)}px - 1rem)`
                : undefined,
            } as CSSProperties
          }
          onFocusCapture={(event) => {
            if (
              offsets.has(title) ||
              !event.target.closest(
                "[data-grid-title-input],[data-grid-title-edit]",
              )
            )
              return;
            const cell = event.target.closest("[data-grid-column]");
            const host = cell?.closest<HTMLElement>(
              '[data-slot="table-container"]',
            );
            if (!host || !cell) return;
            const left =
              cell.getBoundingClientRect().left -
              host.getBoundingClientRect().left;
            if (left < occupied) host.scrollLeft += left - occupied;
          }}
          {...(clipboardValue && cells.viewport)}
        >
          <Table
            aria-label={label}
            role={clipboardValue ? "grid" : undefined}
            aria-multiselectable={clipboardValue ? true : undefined}
            className="table-fixed"
            style={{ width: totalWidth }}
          >
            <TableHeader>
              <TableRow>
                {grid.columns
                  .filter((column) => column.visible)
                  .map((column) => (
                    <TableHead
                      key={column.id}
                      scope="col"
                      aria-sort={
                        order?.key === column.id
                          ? order.direction === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                      data-grid-column-header={column.id}
                      style={cellPosition(column.id)}
                      className={cn(
                        "relative bg-muted/60 pe-3",
                        offsets.has(column.id) && "sticky z-10 bg-muted",
                      )}
                      {...drag.target(column.id)}
                    >
                      <span
                        className="block truncate"
                        {...(column.canMove
                          ? drag.handle(column.id, column.label)
                          : {})}
                      >
                        {column.label}
                        {order?.key === column.id && (
                          <span aria-hidden="true">
                            {order.direction === "asc" ? " ↑" : " ↓"}
                          </span>
                        )}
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
                    </TableHead>
                  ))}
                {rowActions && (
                  <TableHead scope="col" style={{ width: actionsWidth }}>
                    {actionLabel}
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const props = getRowProps?.(row);
                return (
                  <ClickableTableRow
                    {...props}
                    key={row.id}
                    data-entity-list-id={row.id}
                    data-grid-row={row.id}
                    tabIndex={props?.tabIndex ?? -1}
                    href={getHref(row)}
                    hasDetailLink={props?.tabIndex !== 0}
                    className={cn("group", props?.className)}
                    onClick={(event) => {
                      if (window.getSelection()?.toString())
                        event.preventDefault();
                      if (!event.defaultPrevented) props?.onClick?.(event);
                    }}
                  >
                    {grid.visible.map((id) => {
                      const cell = clipboardValue
                        ? cells.cell(row.id, id, {
                            editControl: "[data-grid-edit]",
                            activateControl: "a,[data-grid-edit]",
                          })
                        : undefined;
                      return (
                        <TableCell
                          key={id}
                          {...cell}
                          onKeyDown={
                            cell &&
                            ((event) => {
                              cell.onKeyDown(event);
                              if (
                                event.target === event.currentTarget &&
                                (event.key === "Enter" || event.key === " ")
                              )
                                event.stopPropagation();
                            })
                          }
                          onClick={
                            id === title
                              ? (event) => {
                                  if (
                                    event.defaultPrevented ||
                                    event.shiftKey ||
                                    event.ctrlKey ||
                                    event.metaKey ||
                                    window.getSelection()?.toString() ||
                                    !(event.target instanceof Element) ||
                                    event.target.closest(
                                      "a,button,input,textarea,[data-grid-native-selection]",
                                    )
                                  )
                                    return;
                                  const edit =
                                    event.currentTarget.querySelector<HTMLButtonElement>(
                                      "[data-grid-title-edit]",
                                    );
                                  if (edit) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    edit.click();
                                  }
                                }
                              : undefined
                          }
                          style={cellPosition(id)}
                          className={cn(
                            "overflow-hidden px-2 py-1 align-middle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                            standard ? "h-11 text-sm" : "h-8 text-xs",
                            offsets.has(id) &&
                              "sticky z-10 bg-background group-hover:bg-muted/95 group-data-[state=selected]:bg-muted",
                          )}
                        >
                          {renderCell(row, id, (backward) =>
                            cells.moveFocusByTab(
                              { id: row.id, column: id },
                              backward,
                            ),
                          )}
                        </TableCell>
                      );
                    })}
                    {rowActions && <TableCell>{rowActions(row)}</TableCell>}
                  </ClickableTableRow>
                );
              })}
              {!rows.length && (
                <TableEmptyRow
                  colSpan={grid.visible.length + Number(Boolean(rowActions))}
                  message={emptyMessage}
                />
              )}
            </TableBody>
          </Table>
        </div>
      </GridContextMenu>
    </div>
  );
}
