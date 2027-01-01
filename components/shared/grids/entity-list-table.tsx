"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import Link from "next/link";
import { SlidersHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { ViewScope } from "@/hooks/use-project-view-preference";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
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
import { Button } from "@/components/ui/button";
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
import { gridMenuTarget } from "@/lib/tables/grid-geometry";
import { GridCopyItem } from "./grid-cell-context-menu";
import { GridContextMenu, GridContextMenuItem } from "./grid-context-menu";
import { GridDensityButton, useGridDensity } from "./grid-density";
import { GridToolbar } from "./grid-toolbar";
import { OrderedGridColumnSettings } from "./ordered-grid-column-settings";
import { useGridColumnDrag } from "./use-grid-column-drag";
import { useTableGrid, type GridValue } from "./use-table-grid";

// 同じ表を複数の画面で使う場合、ダイアログ内も含めて個人設定を分ける。
export const EntityListView = createContext<string | null>(null);

type EntityListRowProps = HTMLAttributes<HTMLTableRowElement> & {
  onRowNavigate?: () => void;
  [key: `data-${string}`]: string | number | undefined;
};

function EntityRow({
  href,
  hasDetailLink,
  onRowNavigate,
  expanded,
  colSpan,
  ...props
}: EntityListRowProps & {
  href?: string;
  hasDetailLink: boolean;
  expanded?: ReactNode;
  colSpan: number;
}) {
  const content = href ? (
    <ClickableTableRow
      {...props}
      href={href}
      hasDetailLink={hasDetailLink}
      onRowNavigate={onRowNavigate}
    />
  ) : (
    <TableRow {...props} />
  );
  return (
    <>
      {content}
      {expanded && (
        <TableRow>
          <TableCell
            colSpan={colSpan}
            className="p-0 whitespace-normal break-words"
          >
            <div className="sticky left-0 w-(--entity-detail-width) max-w-full p-2 wrap-anywhere">
              {expanded}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

const SMALL_TABLE_ROWS = 3;

export type EntityListPaste<
  Column extends string,
  Id extends number | string = number,
> = {
  cells: Array<
    ReturnType<typeof planGridPaste<Id, Column>>[number] & {
      columnLabel: string;
      before: string;
    }
  >;
  restoreFocus: () => void;
};

export function EntityListTable<
  Row extends { id: number | string },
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
  sortParam = "listSort",
  getHref,
  linkOnly,
  canRename,
  renderCell,
  getRowProps,
  clipboardValue,
  onPaste,
  onNavigate,
  rowActions,
  rowDetails,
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
  sortParam?: string;
  getHref?: (row: Row) => string;
  linkOnly?: boolean;
  canRename?: (row: Row) => boolean;
  renderCell: (
    row: Row,
    column: Column,
    moveByTab: (backward: boolean) => void,
  ) => ReactNode;
  getRowProps?: (row: Row) => EntityListRowProps;
  clipboardValue?: (row: Row, column: Column) => GridValue;
  onPaste?: (paste: EntityListPaste<Column, Row["id"]>) => void;
  onNavigate?: (row: Row) => void;
  rowActions?: (row: Row) => ReactNode;
  rowDetails?: (row: Row) => ReactNode;
  actionLabel?: string;
  actionWidth?: number;
  emptyMessage: string;
}) {
  const variant = useContext(EntityListView);
  const viewScope = useMemo(
    () =>
      typeof projectId === "number" && variant
        ? { projectId, variant }
        : projectId,
    [projectId, variant],
  );
  const {
    width: viewport,
    elementRef: contentRef,
    measureRef,
  } = useGridViewportWidth();
  const actionsWidth = rowActions ? actionWidth : 0;
  const grid = useOrderedGridColumns(
    viewScope,
    preference,
    columns,
    identifier,
    pinnable,
    { fill: { available: viewport - actionsWidth, candidates: [title] } },
  );
  const [standard, setStandard] = useGridDensity(viewScope, preference);
  const [sort, setSort] = useUrlFilterState(sortParam, "");
  const order = localOrder
    ? parseListOrder(sort, localOrder.fields)
    : serverOrder;
  const rows = localOrder
    ? orderList(originalRows, localOrder.fields, order)
    : originalRows;
  // 数件の表では、並び順や列の設定を1つのボタンにまとめる。並べ替え中は出したままにする。
  const [opened, setOpened] = useState(false);
  const showControls =
    opened ||
    originalRows.length > SMALL_TABLE_ROWS ||
    Boolean(localOrder && order);
  const drag = useGridColumnDrag(grid.moveColumn);
  const fixed = grid.columns.filter((column) => column.fixed && column.visible);
  const offsets = new Map<Column, number>();
  let occupied = 0;
  for (const column of fixed) {
    const width = grid.widths[column.id];
    if (occupied + width > viewport - 120) break;
    offsets.set(column.id, occupied);
    occupied += width;
  }
  const totalWidth = grid.visible.reduce(
    (sum, id) => sum + grid.widths[id],
    actionsWidth,
  );
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const rowIds: Row["id"][] = clipboardValue ? rows.map(({ id }) => id) : [];
  const cells = useTableGrid<Column, Row["id"]>({
    rows: rowIds,
    columns: grid.visible,
    regionRef: contentRef,
    // Leave an editable title's padding to the cell click handler.
    // Shift-click and dragging still select ranges in useTableGrid.
    selectOnClick:
      (!getHref || linkOnly === true) &&
      (canRename
        ? ({ id, column }) => {
            const row = byId.get(String(id));
            return column !== title || !row || !canRename(row);
          }
        : true),
    scope: JSON.stringify([viewScope, preference, rowIds, grid.visible]),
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
          onPaste({
            cells: planned.map((cell) => {
              const { id, column } = cell.address;
              const row = byId.get(String(id));
              const value = row && clipboardValue?.(row, column);
              return {
                ...cell,
                columnLabel: columns[column].label,
                before: value === undefined ? "未取得" : String(value ?? ""),
              };
            }),
            restoreFocus: cells.restorePasteFocus,
          });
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
        {!showControls ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            aria-expanded={false}
            onClick={() => setOpened(true)}
          >
            <SlidersHorizontalIcon data-icon="inline-start" />
            表示設定
          </Button>
        ) : (
          <>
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
          </>
        )}
        {viewport > 0 && totalWidth > viewport && (
          <span className="ms-auto text-xs text-muted-foreground sm:hidden">
            表を左右にスクロール
          </span>
        )}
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
          if (elementRow?.contains(element.closest("[role=dialog]"))) return;
          const row =
            elementRow && byId.get(elementRow.dataset.entityListId ?? "");
          const address = clipboardValue
            ? cells.getAddress(element)
            : undefined;
          const target =
            address &&
            gridMenuTarget(
              cells.rows,
              cells.columns,
              cells.rect,
              address,
              (key) => columns[key].label,
            );
          if (row && (getHref || target))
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
              address,
              label: target?.label ?? rows.indexOf(row) + 1 + "行目",
              scope: cells.scope,
              selected: target?.selected ?? false,
            };
        }}
        showLabel
        label={(target) =>
          target.scope === cells.scope ? target.label : "表示内容が変わりました"
        }
        actions={({ row, address, selected, rename, scope }) =>
          scope !== cells.scope || !byId.has(String(row.id)) ? (
            <GridContextMenuItem disabled>
              セルを選び直してください
            </GridContextMenuItem>
          ) : (
            <>
              {getHref && (
                <GridContextMenuItem asChild>
                  <Link
                    href={getHref(row)}
                    onNavigate={() => onNavigate?.(row)}
                  >
                    詳細を開く
                  </Link>
                </GridContextMenuItem>
              )}
              {rename && (
                <GridContextMenuItem afterClose onSelect={() => rename.click()}>
                  名称を変更
                </GridContextMenuItem>
              )}
              {address && (
                <GridCopyItem
                  selected={selected}
                  read={() => cells.clipboardText(address, selected)}
                />
              )}
            </>
          )
        }
      >
        <div
          className={cn(
            "min-w-0 rounded-md border [&>[data-slot=table-container]]:scroll-ps-(--entity-fixed-width) [&_[data-grid-selected=true]]:bg-accent",
            !rows.length && "@container/entity-list",
          )}
          style={
            {
              "--entity-detail-width":
                rowDetails && viewport ? viewport + "px" : undefined,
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
          // cells.viewportのrefより後に置き、幅の計測も続ける。
          ref={measureRef}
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
                  <EntityRow
                    {...props}
                    key={row.id}
                    expanded={rowDetails?.(row)}
                    colSpan={grid.visible.length + Number(Boolean(rowActions))}
                    data-entity-list-id={row.id}
                    data-grid-row={row.id}
                    tabIndex={props?.tabIndex ?? -1}
                    href={linkOnly ? undefined : getHref?.(row)}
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
                            "overflow-hidden px-2 align-middle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                            standard ? "h-11 py-2 text-sm" : "h-8 py-1 text-xs",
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
                    {rowActions && (
                      <TableCell className={standard ? "py-2" : "py-0.5"}>
                        {rowActions(row)}
                      </TableCell>
                    )}
                  </EntityRow>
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
