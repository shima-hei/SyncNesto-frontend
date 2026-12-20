"use client";

import type { ReactElement, ReactNode } from "react";
import { toast } from "sonner";
import {
  gridMenuTarget,
  type GridAddress,
  type getGridRectangle,
} from "@/lib/tables/grid-geometry";
import { GridContextMenu, GridContextMenuItem } from "./grid-context-menu";

type Cell<Row, Column> = {
  address: GridAddress<Row, Column>;
  cell: HTMLElement;
};

export function GridCopyItem({
  selected,
  read,
  copy,
  label,
}: {
  selected: boolean;
  read: () => string;
  copy?: (text: string) => void;
  label?: string;
}) {
  return (
    <GridContextMenuItem
      onSelect={() => {
        const text = read();
        if (copy) copy(text);
        else
          void navigator.clipboard
            .writeText(text)
            .catch(() => toast.error("コピーできませんでした"));
      }}
    >
      {label ?? (selected ? "選択範囲をコピー" : "セルをコピー")}
    </GridContextMenuItem>
  );
}

export function GridCellContextMenu<Row, Column>({
  grid,
  columnLabel,
  className,
  children,
  beforeCopy,
  afterCopy,
  copy,
  wrapGrid,
}: {
  grid: {
    rows: readonly Row[];
    columns: readonly Column[];
    scope: string;
    rect: ReturnType<typeof getGridRectangle>;
    getAddress: (element: Element) => GridAddress<Row, Column> | undefined;
    clipboardText: (
      address: GridAddress<Row, Column>,
      useRange: boolean,
    ) => string;
  };
  columnLabel: (key: Column, index: number) => string;
  className?: string;
  children: ReactElement;
  beforeCopy?: (target: Cell<Row, Column>) => ReactNode;
  afterCopy?: (target: Cell<Row, Column>) => ReactNode;
  copy?: (text: string) => void;
  wrapGrid?: (content: ReactElement) => ReactElement;
}) {
  return (
    <GridContextMenu
      className={className}
      wrapGrid={wrapGrid}
      targetFrom={(element) => {
        if (
          element.closest(
            "input,textarea,select,button,[contenteditable],[data-grid-native-selection]",
          )
        )
          return;
        const cell = element.closest<HTMLElement>(
          "[data-grid-column],td[data-screen-column]",
        );
        const address = cell && grid.getAddress(cell);
        if (
          !address ||
          !cell ||
          cell.contains(element.closest("[role=dialog]"))
        )
          return;
        const target = gridMenuTarget(
          grid.rows,
          grid.columns,
          grid.rect,
          address,
          columnLabel,
        );
        if (target) return { ...target, address, cell, scope: grid.scope };
      }}
      label={(target) =>
        target.scope === grid.scope ? target.label : "表示内容が変わりました"
      }
      showLabel
      actions={(target) =>
        target.scope !== grid.scope ? (
          <GridContextMenuItem disabled>
            セルを選び直してください
          </GridContextMenuItem>
        ) : (
          <>
            {beforeCopy?.(target)}
            <GridCopyItem
              selected={target.selected}
              read={() => grid.clipboardText(target.address, target.selected)}
              copy={copy}
            />
            {afterCopy?.(target)}
          </>
        )
      }
    >
      {children}
    </GridContextMenu>
  );
}
