"use client";

import type { ComponentProps, ReactElement } from "react";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { GridContextMenu, GridContextMenuItem } from "./grid-context-menu";
import { measureGridColumn } from "./grid-column-resize-handle";
import type { OrderedGridColumnOption } from "./ordered-grid-column-settings";

export function GridColumnContextMenu<Id extends string>({
  children,
  columns,
  onWidth,
  onFixed,
  onVisibility,
  onMove,
  autoSize,
  viewport,
}: {
  children: ReactElement;
  columns: OrderedGridColumnOption<Id>[];
  onWidth: (id: Id, width: number) => void;
  onFixed: (id: Id, fixed: boolean) => void;
  onVisibility: (id: Id, visible: boolean) => void;
  onMove: (id: Id, direction: -1 | 1) => void;
  autoSize?: (id: Id, header: HTMLTableCellElement) => number;
  viewport?: ComponentProps<"div"> & {
    [property: `data-${string}`]: string | undefined;
  };
}) {
  const visible = columns.filter((column) => column.visible);
  function getHeader(element: Element) {
    return element.closest<HTMLElement>("[data-grid-column-header]");
  }
  return (
    <GridContextMenu<{
      column: OrderedGridColumnOption<Id>;
      header: HTMLElement;
    }>
      className="contents"
      label={({ column }) => `${column.label}の列操作`}
      focusTarget={(element) =>
        getHeader(element)?.querySelector<HTMLElement>('[role="separator"]') ??
        undefined
      }
      targetFrom={(element) => {
        const header = getHeader(element);
        const column = visible.find(
          ({ id }) => id === header?.dataset.gridColumnHeader,
        );
        if (header && column) return { header, column };
      }}
      actions={({ column, header }) => {
        const { id, fixed, canFix, canMove, required } = column;
        const index = visible.indexOf(column);
        const movable = (items: OrderedGridColumnOption<Id>[]) =>
          canMove !== false &&
          items.some(
            (candidate) =>
              candidate.fixed === fixed && candidate.canMove !== false,
          );
        return (
          <>
            <GridContextMenuItem
              onSelect={() =>
                onWidth(
                  id,
                  clampGridColumnWidth(
                    autoSize && header instanceof HTMLTableCellElement
                      ? autoSize(id, header)
                      : measureGridColumn(header),
                  ),
                )
              }
            >
              幅を内容に合わせる
            </GridContextMenuItem>
            {movable(visible.slice(0, index)) && (
              <GridContextMenuItem onSelect={() => onMove(id, -1)}>
                前の列へ移動
              </GridContextMenuItem>
            )}
            {movable(visible.slice(index + 1)) && (
              <GridContextMenuItem onSelect={() => onMove(id, 1)}>
                後ろの列へ移動
              </GridContextMenuItem>
            )}
            {canFix && (
              <GridContextMenuItem onSelect={() => onFixed(id, !fixed)}>
                {fixed ? "固定を解除" : "固定する"}
              </GridContextMenuItem>
            )}
            {!required && (
              <GridContextMenuItem
                afterClose
                onSelect={() => {
                  const table = header.closest('table,[role="grid"]');
                  onVisibility(id, false);
                  requestAnimationFrame(() => {
                    table
                      ?.querySelector<HTMLElement>(
                        '[data-grid-column-header] [role="separator"]',
                      )
                      ?.focus({
                        preventScroll: true,
                      });
                  });
                }}
              >
                非表示にする
              </GridContextMenuItem>
            )}
          </>
        );
      }}
    >
      {viewport ? <div {...viewport}>{children}</div> : children}
    </GridContextMenu>
  );
}
