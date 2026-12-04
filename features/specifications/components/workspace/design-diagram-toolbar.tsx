"use client";

import type { ReactNode, Ref } from "react";
import { Maximize2Icon, Minimize2Icon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DiagramAction } from "./diagram-action";

export function DiagramFocusAction({
  active,
  onToggle,
}: {
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <DiagramAction
      label={active ? "集中表示を解除" : "集中表示"}
      aria-pressed={active}
      onClick={onToggle}
    >
      {active ? <Minimize2Icon /> : <Maximize2Icon />}
    </DiagramAction>
  );
}

export function DesignDiagramToolbar({
  children,
  toolbarRef,
  className,
}: {
  children: ReactNode;
  toolbarRef?: Ref<HTMLDivElement>;
  className?: string;
}) {
  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="作図ツール"
      data-diagram-toolbar=""
      className={cn(
        "flex min-w-0 shrink-0 flex-wrap items-center gap-0.5",
        className,
      )}
      onKeyDown={(event) => {
        if (
          event.defaultPrevented ||
          !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) ||
          !(event.target instanceof HTMLElement) ||
          !event.target.closest("button")
        )
          return;
        const buttons = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:not([disabled])",
          ),
        ].filter((button) => button.getClientRects().length);
        if (!buttons.length) return;
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : (index +
                  (event.key === "ArrowRight" ? 1 : -1) +
                  buttons.length) %
                buttons.length;
        event.preventDefault();
        buttons[next].focus();
      }}
    >
      {children}
    </div>
  );
}
