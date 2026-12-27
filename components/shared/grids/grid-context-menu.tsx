"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { ContextMenu } from "radix-ui";

// Keep nested grid actions inside a pane that handles outside clicks.
export const GridMenuContainer = createContext<HTMLElement | null>(null);

const DeferredMenuAction = createContext<((action: () => void) => void) | null>(
  null,
);

export function GridContextMenu<T>({
  children,
  className = "min-w-0",
  targetFrom,
  label,
  showLabel = false,
  focusTarget,
  wrapGrid,
  portalContainer,
  actions,
}: {
  children: ReactElement;
  className?: string;
  targetFrom: (element: Element) => T | undefined;
  label?: (target: T) => string;
  showLabel?: boolean;
  focusTarget?: (element: Element) => HTMLElement | SVGElement | undefined;
  portalContainer?: HTMLElement | null;
  wrapGrid?: (content: ReactElement) => ReactElement;
  actions: (target: T) => ReactNode;
}) {
  const [target, setTarget] = useState<T>();
  const pane = useContext(GridMenuContainer);
  const focusOrigin = useRef<HTMLElement | SVGElement | null>(null);
  const trigger = useRef<HTMLSpanElement>(null);
  const onDismiss = useRef<(() => void) | null>(null);
  function open(element: EventTarget, at?: { x: number; y: number }) {
    if (!(element instanceof Element) || !trigger.current) return false;
    const match = targetFrom(element);
    if (match === undefined) return false;
    focusOrigin.current =
      focusTarget?.(element) ??
      element.closest<HTMLElement | SVGElement>("a,button,[tabindex]") ??
      element.closest<HTMLElement>("[data-grid-row]");
    setTarget(match);
    const anchor = element.getBoundingClientRect();
    // A focused cell can be wider than the viewport after horizontal scrolling.
    const bound = (position: number, size: number) =>
      Math.max(8, Math.min(position, size - 8));
    trigger.current.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX:
          at?.x ?? bound(anchor.left, document.documentElement.clientWidth),
        clientY:
          at?.y ?? bound(anchor.bottom, document.documentElement.clientHeight),
        button: 2,
      }),
    );
    return true;
  }
  const name = target !== undefined ? label?.(target) : undefined;
  return (
    <ContextMenu.Root modal={false}>
      <div
        className={className}
        onContextMenu={(event) => {
          if (
            !event.defaultPrevented &&
            open(event.target, { x: event.clientX, y: event.clientY })
          )
            event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (
            !event.defaultPrevented &&
            (event.key === "ContextMenu" ||
              (event.shiftKey && event.key === "F10")) &&
            open(event.target)
          )
            event.preventDefault();
        }}
      >
        {wrapGrid ? wrapGrid(children) : children}
      </div>
      <ContextMenu.Trigger ref={trigger} className="hidden" aria-hidden />
      <ContextMenu.Portal
        container={portalContainer === undefined ? pane : portalContainer}
      >
        <ContextMenu.Content
          aria-label={name}
          collisionPadding={8}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const action = onDismiss.current;
            onDismiss.current = null;
            if (showLabel) setTarget(undefined);
            if (focusOrigin.current?.isConnected)
              focusOrigin.current.focus({ preventScroll: true });
            if (action) requestAnimationFrame(action);
          }}
          className="z-50 max-h-[var(--radix-context-menu-content-available-height)] min-w-[min(11rem,50vw-12px)] max-w-[min(100vw-1rem,var(--radix-context-menu-content-available-width))] overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {showLabel && name && (
            <ContextMenu.Label className="mb-1 max-w-64 border-b px-2 py-1.5 text-xs font-medium whitespace-pre-line text-muted-foreground wrap-anywhere">
              {name}
            </ContextMenu.Label>
          )}
          <DeferredMenuAction.Provider
            value={(action) => {
              onDismiss.current = action;
            }}
          >
            {target !== undefined && actions(target)}
          </DeferredMenuAction.Provider>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function GridContextMenuItem({
  children,
  onSelect,
  disabled = false,
  asChild = false,
  afterClose = false,
}: {
  children: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  asChild?: boolean;
  afterClose?: boolean;
}) {
  const defer = useContext(DeferredMenuAction);
  return (
    <ContextMenu.Item
      asChild={asChild}
      onSelect={() => {
        if (afterClose && defer && onSelect) defer(onSelect);
        else onSelect?.();
      }}
      disabled={disabled}
      className="flex min-h-8 cursor-default items-center rounded-sm px-2 py-1 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-50"
    >
      {children}
    </ContextMenu.Item>
  );
}
