"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { GridAddress } from "@/lib/tables/grid-geometry";

// React events from a portal can bubble through the grid. Ignore a dialog
// opened by a cell, but keep the grid interactive inside its own parent dialog.
export function isGridTarget(
  region: Element,
  target: EventTarget,
): target is Element {
  return (
    target instanceof Element &&
    region.contains(target) &&
    !region.contains(target.closest("[role=dialog]"))
  );
}

export function useGridPointerRange<Row, Column>({
  disabled,
  getAddress,
  focusCell,
  onRange,
  allowReadOnlyInputs = false,
}: {
  disabled: boolean;
  allowReadOnlyInputs?: boolean;
  getAddress: (element: Element | null) => GridAddress<Row, Column> | undefined;
  focusCell: (cell: GridAddress<Row, Column>) => void;
  onRange: (
    anchor: GridAddress<Row, Column>,
    end: GridAddress<Row, Column>,
  ) => void;
}) {
  const pointer = useRef<{
    anchor: GridAddress<Row, Column>;
    id: number;
    x: number;
    y: number;
    moved: boolean;
  }>(undefined);
  const suppressClick = useRef(false);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    suppressClick.current = false;
    if (
      disabled ||
      event.button !== 0 ||
      event.pointerType === "touch" ||
      !isGridTarget(event.currentTarget, event.target) ||
      event.target.closest(
        "a,button,select,textarea,label,[contenteditable],[data-grid-native-selection]",
      ) ||
      (event.target instanceof HTMLInputElement &&
        (!allowReadOnlyInputs ||
          !event.target.readOnly ||
          event.target.disabled ||
          event.shiftKey))
    )
      return;
    const anchor = getAddress(event.target);
    if (!anchor) return;
    if (event.shiftKey) {
      // The click handler extends the range from the cell focused before this press.
      event.preventDefault();
      return;
    }
    pointer.current = {
      anchor,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const gesture = pointer.current;
    if (
      disabled ||
      !gesture ||
      gesture.id !== event.pointerId ||
      event.buttons !== 1
    )
      return;
    if (!gesture.moved) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 5)
        return;
      gesture.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      window.getSelection()?.removeAllRanges();
      focusCell(gesture.anchor);
    }
    const end = getAddress(
      document.elementFromPoint(event.clientX, event.clientY),
    );
    if (end) onRange(gesture.anchor, end);
  }

  function onPointerUp() {
    pointer.current = undefined;
  }

  function onPointerCancel() {
    pointer.current = undefined;
    suppressClick.current = false;
  }

  function interceptDragClick(event: MouseEvent<HTMLElement>) {
    if (!suppressClick.current || event.detail === 0) return false;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    interceptDragClick,
  };
}
