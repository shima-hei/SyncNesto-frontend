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
              const header = event.currentTarget.closest("th");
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

export function measureGridColumn(header: HTMLTableCellElement) {
  const index = header.cellIndex;
  const table = header.closest("table");
  const context = document.createElement("canvas").getContext("2d");
  if (!table || !context) return header.offsetWidth;
  let measured = 72;
  for (const row of table.rows) {
    const cell = row.cells[index];
    if (!cell || cell.colSpan !== 1) continue;
    const style = getComputedStyle(cell);
    context.font = style.font;
    for (const line of cell.innerText.split("\n")) {
      measured = Math.max(
        measured,
        context.measureText(line.trim()).width + 36,
      );
    }
  }
  return measured;
}
