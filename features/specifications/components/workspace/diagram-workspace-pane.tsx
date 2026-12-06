"use client";

import { useRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { DiagramPaneResize } from "./diagram-pane-resize";

export function DiagramWorkspacePane({
  side,
  width,
  resizeLabel,
  onWidthChange,
  className,
  children,
  ...props
}: Omit<ComponentProps<"aside">, "style"> & {
  side: "left" | "right";
  width: number;
  resizeLabel: string;
  onWidthChange: (width: number) => void;
}) {
  const pane = useRef<HTMLElement>(null);
  return (
    <aside
      {...props}
      ref={pane}
      style={{ width }}
      className={cn(
        "relative min-h-0 min-w-0 max-w-full bg-background lg:shrink-0",
        className,
      )}
    >
      <DiagramPaneResize
        pane={pane}
        width={width}
        side={side}
        label={resizeLabel}
        onChange={onWidthChange}
      />
      {children}
    </aside>
  );
}
