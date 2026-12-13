"use client";

import {
  useRef,
  useState,
  type ClipboardEvent,
  type MouseEvent,
  type RefObject,
} from "react";
import {
  getAdjacentGridCell,
  getGridRectangle,
  type GridAddress,
  type GridRange,
} from "@/lib/tables/grid-geometry";
import { toSpreadsheetTsv } from "@/lib/tables/tabular-text";
import { isGridTarget, useGridPointerRange } from "./use-grid-pointer-range";

export type GridValue = string | number | null | undefined;

function isRangeEscape(event: KeyboardEvent) {
  return (
    event.key === "Escape" &&
    event.target instanceof Element &&
    event.target.hasAttribute("data-grid-column") &&
    event.target
      .closest('[role="grid"]')
      ?.querySelector("[data-grid-selected=true]")
  );
}

// Radix handles Escape in capture, before the focused cell can clear its range.
export function onGridDialogEscape(event: KeyboardEvent) {
  if (isRangeEscape(event)) event.preventDefault();
}

export function useTableGrid<
  Column extends string,
  Row extends number | string = number,
>({
  rows,
  columns,
  value,
  onPasteCells,
  regionRef,
  scope,
  revealRow,
  selectOnClick = true,
}: {
  rows: readonly Row[];
  columns: readonly Column[];
  value: (address: GridAddress<Row, Column>) => GridValue;
  onPasteCells?: (
    text: string,
    address: GridAddress<Row, Column>,
    range?: GridRange<Row, Column>,
  ) => void;
  regionRef?: RefObject<HTMLDivElement | null>;
  scope: string;
  revealRow?: (id: Row) => boolean;
  selectOnClick?: boolean | ((address: GridAddress<Row, Column>) => boolean);
}) {
  type Address = GridAddress<Row, Column>;
  const localRegion = useRef<HTMLDivElement>(null);
  const region = regionRef ?? localRegion;
  const pasteOrigin = useRef<Address>(undefined);
  const [state, setState] = useState<{
    scope: string;
    active: Address;
    range?: GridRange<Row, Column>;
  }>();
  const active =
    state?.scope === scope &&
    rows.includes(state.active.id) &&
    columns.includes(state.active.column)
      ? state.active
      : rows[0] !== undefined && columns[0] !== undefined
        ? { id: rows[0], column: columns[0] }
        : undefined;
  const range = state?.scope === scope ? state.range : undefined;
  const rect = getGridRectangle(rows, columns, range);
  const idsByAttribute = new Map(rows.map((row) => [String(row), row]));
  const rowIndexes = new Map(rows.map((row, index) => [row, index]));
  const columnIndexes = new Map(
    columns.map((column, index) => [column, index]),
  );

  function getAddress(element: Element | null): Address | undefined {
    const target = element?.closest<HTMLElement>("[data-grid-column]");
    if (!target || !region.current?.contains(target)) return;
    const id = idsByAttribute.get(target.dataset.gridRow ?? "");
    const column = target.dataset.gridColumn as Column;
    if (id !== undefined && columnIndexes.has(column)) return { id, column };
  }

  function focus(address: Address) {
    const selector = `[data-grid-row="${CSS.escape(String(address.id))}"][data-grid-column="${CSS.escape(address.column)}"]`;
    const cell = region.current?.querySelector<HTMLElement>(selector);
    if (cell) {
      cell.focus();
      return true;
    }
    if (!revealRow?.(address.id)) return false;
    requestAnimationFrame(() => {
      const revealed = region.current?.querySelector<HTMLElement>(selector);
      (revealed ?? region.current)?.focus({ preventScroll: true });
    });
    return true;
  }

  function moveFocusByTab(address: Address, backward: boolean) {
    const row = rowIndexes.get(address.id);
    const column = columnIndexes.get(address.column);
    if (row === undefined || column === undefined || !columns.length) return;
    const next = row * columns.length + column + (backward ? -1 : 1);
    const id = rows[Math.floor(next / columns.length)];
    const field = columns[next % columns.length];
    if (
      id === undefined ||
      field === undefined ||
      !focus({ id, column: field })
    )
      region.current?.focus();
  }

  function select(anchor: Address, end: Address) {
    setState({ scope, active: end, range: { anchor, end } });
  }

  const { interceptDragClick, ...pointer } = useGridPointerRange({
    disabled: false,
    getAddress,
    focusCell: focus,
    onRange: select,
  });

  function clear() {
    if (active) setState({ scope, active });
  }

  function cell(
    id: Row,
    column: Column,
    controls?: { editControl: string; activateControl: string },
  ) {
    const selected =
      rect &&
      (rowIndexes.get(id) ?? -1) >= rect.top &&
      (rowIndexes.get(id) ?? -1) <= rect.bottom &&
      (columnIndexes.get(column) ?? -1) >= rect.left &&
      (columnIndexes.get(column) ?? -1) <= rect.right;
    return {
      "data-grid-row": id,
      "data-grid-column": column,
      "data-grid-selected": selected ? "true" : undefined,
      "aria-selected": selected || undefined,
      tabIndex: active?.id === id && active.column === column ? 0 : -1,
      onFocus: (event: React.FocusEvent<HTMLElement>) => {
        if (
          event.target !== event.currentTarget ||
          (active?.id === id && active.column === column)
        )
          return;
        setState({ scope, active: { id, column }, range });
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (
          event.target !== event.currentTarget ||
          (event.defaultPrevented && !isRangeEscape(event.nativeEvent)) ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey
        )
          return;
        const current = { id, column };
        const end = getAdjacentGridCell(rows, columns, current, event.key);
        if (end) {
          event.preventDefault();
          focus(end);
          if (event.shiftKey) select(range?.anchor ?? current, end);
          else setState({ scope, active: end });
        } else if (event.key === "Escape" && rect) {
          event.preventDefault();
          event.stopPropagation();
          clear();
        } else if (event.key === "Enter" || event.key === "F2") {
          const control = event.currentTarget.querySelector<HTMLElement>(
            event.key === "F2"
              ? (controls?.editControl ?? "button:not([disabled])")
              : (controls?.activateControl ?? "a,button:not([disabled])"),
          );
          if (control) {
            event.preventDefault();
            control.click();
          }
        }
      },
    };
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (
      interceptDragClick(event) ||
      (!selectOnClick && !event.shiftKey) ||
      !isGridTarget(event.currentTarget, event.target) ||
      event.target.closest(
        "a,button,input,textarea,select,label,[contenteditable],[data-grid-native-selection]",
      )
    )
      return;
    const end = getAddress(event.target);
    if (
      !end ||
      (!event.shiftKey &&
        typeof selectOnClick === "function" &&
        !selectOnClick(end))
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const anchor = event.shiftKey
      ? (range?.anchor ?? getAddress(document.activeElement) ?? active ?? end)
      : end;
    focus(end);
    select(anchor, end);
  }

  function clipboardText(current: Address, useRange = true) {
    const cells =
      useRange && rect
        ? rows
            .slice(rect.top, rect.bottom + 1)
            .map((id) =>
              columns
                .slice(rect.left, rect.right + 1)
                .map((column) => value({ id, column })),
            )
        : [[value(current)]];
    return toSpreadsheetTsv(cells);
  }

  function onCopy(event: ClipboardEvent<HTMLDivElement>) {
    if (
      !isGridTarget(event.currentTarget, event.target) ||
      event.target.closest("input,textarea,[contenteditable]") ||
      window.getSelection()?.toString()
    )
      return;
    const current = getAddress(event.target);
    if (!current) return;
    event.clipboardData.setData("text/plain", clipboardText(current));
    event.preventDefault();
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    if (
      !onPasteCells ||
      !isGridTarget(event.currentTarget, event.target) ||
      event.target.closest("input,textarea,[contenteditable]") ||
      !event.clipboardData.types.includes("text/plain")
    )
      return;
    const current = getAddress(event.target);
    if (!current) return;
    event.preventDefault();
    pasteOrigin.current = current;
    onPasteCells(event.clipboardData.getData("text/plain"), current, range);
  }

  return {
    cell,
    rows,
    columns,
    rect,
    scope,
    getAddress,
    clipboardText,
    clear,
    moveFocusByTab,
    restorePasteFocus: () => {
      const origin = pasteOrigin.current;
      if (origin) focus(origin);
    },
    viewport: { ref: region, ...pointer, onClickCapture, onCopy, onPaste },
  };
}
