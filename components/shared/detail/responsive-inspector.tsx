"use client";

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { XIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useInspectorContent } from "./use-inspector-content";
import { Button } from "@/components/ui/button";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import {
  CommentPaneResizeHandle,
  useResizablePaneWidth,
} from "@/components/shared/comments/comment-pane-resize";
import { InspectorSheetContent } from "./inspector-sheet-content";

const mediaQuery = "(min-width: 1280px)";
const getWide = () => window.matchMedia(mediaQuery).matches;
const getServerWide = () => false;
const widths = { initial: 400, min: 320, max: 560 };

function subscribe(callback: () => void) {
  const query = window.matchMedia(mediaQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

export function ResponsiveInspector({
  projectId,
  preference,
  title,
  open,
  keepMounted = false,
  availableWidth,
  closeLabel,
  trigger,
  onOpenChange,
  children,
}: {
  projectId: number;
  preference: string;
  title: string;
  open: boolean;
  keepMounted?: boolean;
  availableWidth?: number;
  closeLabel?: string;
  trigger: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => boolean | void;
  children: ReactNode;
}) {
  const wideScreen = useSyncExternalStore(subscribe, getWide, getServerWide);
  const wide = wideScreen && (!availableWidth || availableWidth >= 752);
  // Leave 420px for the main document alongside the 12px gap.
  const max =
    availableWidth && wide
      ? Math.min(widths.max, availableWidth - 432)
      : widths.max;
  const bounds = { ...widths, max, initial: Math.min(widths.initial, max) };
  const id = useId();
  const { user } = useAuth();
  const { tenant } = useTenant();
  const pane = useResizablePaneWidth(
    `syncnesto:inspector-width:${user?.demo?.id ?? "normal"}:${user?.id}:${tenant?.id}:${projectId}:${preference}`,
    bounds,
  );
  const closeButton = useRef<HTMLButtonElement>(null);
  const { contentNode, placeContent, protectContent } = useInspectorContent();

  useEffect(() => {
    if (wide && open) closeButton.current?.focus({ preventScroll: true });
  }, [open, wide]);

  function restoreFocus() {
    if (trigger.current?.isConnected)
      trigger.current.focus({ preventScroll: true });
  }

  function close() {
    if (onOpenChange(false) === false) return;
    requestAnimationFrame(restoreFocus);
  }

  function inlineEscape(event: KeyboardEvent) {
    if (
      wide &&
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
    ) {
      event.stopPropagation();
      close();
    }
  }

  return (
    <>
      {!wide ? (
        <Sheet open={open} onOpenChange={onOpenChange}>
          <InspectorSheetContent
            preference={`${tenant?.id}:${projectId}:${preference}`}
            previousPreference={`${projectId}:${preference}`}
            closeLabel={closeLabel}
            onInteractOutside={protectContent}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!getWide() || (availableWidth && availableWidth < 752))
                restoreFocus();
            }}
            className="p-0"
          >
            <SheetTitle className="sr-only">{title}</SheetTitle>
            <SheetDescription className="sr-only">
              選択した対象の詳細を表示します。
            </SheetDescription>
            <div ref={placeContent} className="contents [&>div]:contents" />
          </InspectorSheetContent>
        </Sheet>
      ) : (
        open && (
          <aside
            id={id}
            aria-label={title}
            data-responsive-inspector="inline"
            style={
              {
                "--inspector-width": `${pane.width}px`,
                maxWidth: availableWidth ? max : undefined,
              } as CSSProperties
            }
            className="sticky top-2 flex max-h-[calc(100dvh-3rem)] w-[var(--inspector-width)] max-w-[45%] min-w-0 shrink-0 flex-col rounded-md border bg-background"
            onKeyDown={inlineEscape}
          >
            <Button
              ref={closeButton}
              type="button"
              size={closeLabel ? "sm" : "icon-sm"}
              variant="ghost"
              aria-label={closeLabel ?? "詳細を閉じる"}
              className="absolute top-2 right-2 z-20"
              onClick={close}
            >
              {closeLabel ?? <XIcon aria-hidden />}
            </Button>
            <CommentPaneResizeHandle
              {...pane}
              pane={id}
              bounds={bounds}
              label="詳細ペインの幅"
            />
            <div ref={placeContent} className="contents [&>div]:contents" />
          </aside>
        )
      )}
      {(open || keepMounted) &&
        contentNode &&
        createPortal(
          <div className="contents" onKeyDown={inlineEscape}>
            {children}
          </div>,
          contentNode,
        )}
    </>
  );
}
