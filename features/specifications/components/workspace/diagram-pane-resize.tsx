"use client";

import { useRef, type RefObject } from "react";

export function DiagramPaneResize({
  pane,
  width,
  side,
  label,
  onChange,
}: {
  pane: RefObject<HTMLElement | null>;
  width: number;
  side: "left" | "right";
  label: string;
  onChange: (width: number) => void;
}) {
  const drag = useRef<{ x: number; width: number; pointer: number }>(null);
  const adjust = (value: number) => {
    const section = pane.current?.parentElement;
    const limit = section
      ? Math.max(224, Math.floor(section.clientWidth * 0.36))
      : 480;
    return Math.round(
      Math.min(limit, Math.max(side === "left" ? 160 : 224, value)),
    );
  };
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      tabIndex={0}
      aria-valuemin={side === "left" ? 160 : 224}
      aria-valuemax={720}
      aria-valuenow={width}
      className={`absolute inset-y-0 z-20 hidden w-2 touch-none cursor-col-resize hover:bg-ring/20 focus-visible:bg-ring/30 focus-visible:outline-none lg:block ${side === "left" ? "right-0" : "left-0"}`}
      onPointerDown={(event) => {
        if (event.button !== 0 || !pane.current) return;
        drag.current = {
          x: event.clientX,
          width: pane.current.offsetWidth,
          pointer: event.pointerId,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const previous = drag.current;
        const element = event.currentTarget.parentElement;
        if (previous?.pointer !== event.pointerId || !element) return;
        element.style.width = `${adjust(previous.width + (event.clientX - previous.x) * (side === "left" ? 1 : -1))}px`;
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer !== event.pointerId || !pane.current) return;
        drag.current = null;
        onChange(Math.round(pane.current.offsetWidth));
      }}
      onKeyDown={(event) => {
        if (!pane.current || !["ArrowLeft", "ArrowRight"].includes(event.key))
          return;
        event.preventDefault();
        onChange(
          adjust(
            pane.current.offsetWidth +
              (event.key === "ArrowRight" ? 16 : -16) *
                (side === "left" ? 1 : -1),
          ),
        );
      }}
    />
  );
}
