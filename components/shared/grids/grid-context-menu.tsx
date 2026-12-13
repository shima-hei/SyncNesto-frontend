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

const DeferredMenuAction = createContext<((action: () => void) => void) | null>(
  null,
);

export function GridContextMenu<T>({
  children,
  className = "min-w-0",
  targetFrom,
  label,
  focusTarget,
  wrapGrid,
  portalContainer,
  actions,
}: {
  children: ReactElement;
  className?: string;
  targetFrom: (element: Element) => T | undefined;
  label?: (target: T) => string;
  focusTarget?: (element: Element) => HTMLElement | SVGElement | undefined;
  portalContainer?: HTMLElement | null;
  wrapGrid?: (content: ReactElement) => ReactElement;
  actions: (target: T) => ReactNode;
}) {
  const [target, setTarget] = useState<T>();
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
    trigger.current.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: at?.x ?? anchor.left,
        clientY: at?.y ?? anchor.bottom,
        button: 2,
      }),
    );
    return true;
  }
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
      <ContextMenu.Portal container={portalContainer}>
        <ContextMenu.Content
          aria-label={target !== undefined ? label?.(target) : undefined}
          collisionPadding={8}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const action = onDismiss.current;
            onDismiss.current = null;
            if (focusOrigin.current?.isConnected)
              focusOrigin.current.focus({ preventScroll: true });
            if (action) requestAnimationFrame(action);
          }}
          className="z-50 max-h-[var(--radix-context-menu-content-available-height)] min-w-44 max-w-[calc(100vw-1rem)] overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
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
