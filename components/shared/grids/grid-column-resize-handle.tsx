"use client";

import { useRef } from "react";

export function GridColumnResizeHandle({
  label,
  width,
  onPreview,
  onResize,
  autoSize,
  clamp,
}: {
  label: string;
  width: number;
  onPreview?: (width?: number) => void;
  onResize: (width: number) => void;
  autoSize?: true | (() => number);
  clamp: (width: number) => number;
}) {
  const drag = useRef<{ origin: number; width: number; next: number }>(null);

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={`${label}をリサイズ`}
      aria-valuenow={width}
      aria-valuemin={clamp(0)}
      aria-valuemax={Math.max(width, clamp(Number.MAX_SAFE_INTEGER))}
      className="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none border-r border-border hover:border-ring focus-visible:outline-2 focus-visible:outline-ring"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        onResize(clamp(width + (event.key === "ArrowLeft" ? -8 : 8)));
      }}
      onDoubleClick={
        autoSize
          ? (event) => {
              const header = event.currentTarget.closest<HTMLElement>(
                'th, [role="columnheader"]',
              );
              const measured =
                typeof autoSize === "function"
                  ? autoSize()
                  : header
                    ? measureGridColumn(header)
                    : width;
              onResize(clamp(measured));
            }
          : undefined
      }
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { origin: event.clientX, width, next: width };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        drag.current.next = clamp(
          drag.current.width + event.clientX - drag.current.origin,
        );
        onPreview?.(drag.current.next);
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        onResize(drag.current.next);
        drag.current = null;
        onPreview?.();
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        onPreview?.();
      }}
    />
  );
}

function* displayedCells(header: HTMLElement) {
  if (header instanceof HTMLTableCellElement) {
    const table = header.closest("table");
    if (!table) return;
    for (const row of table.rows) {
      const cell = row.cells[header.cellIndex];
      if (cell?.colSpan === 1) yield cell;
    }
    return;
  }
  yield header;
  const grid = header.closest('[role="grid"]');
  if (!grid) return;
  for (const cell of grid.querySelectorAll<HTMLElement>("[data-grid-column]")) {
    if (cell.dataset.gridColumn === header.dataset.gridColumnHeader) yield cell;
  }
}

export function measureGridColumn(header: HTMLElement) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return header.offsetWidth;
  let measured = 72;
  for (const cell of displayedCells(header)) {
    const editor = cell.querySelector<HTMLInputElement | HTMLSelectElement>(
      "input[data-grid-fit-value],select[data-grid-fit-value]",
    );
    const style = getComputedStyle(editor ?? cell);
    context.font = style.font;
    const content =
      editor instanceof HTMLSelectElement
        ? (editor.selectedOptions[0]?.text ?? "")
        : (editor?.value ?? cell.innerText);
    for (const line of content.split("\n")) {
      measured = Math.max(
        measured,
        context.measureText(editor ? line : line.trim()).width +
          (editor ? 52 : 36),
      );
    }
  }
  return measured;
}
