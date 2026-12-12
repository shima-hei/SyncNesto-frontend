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
  trigger,
  onOpenChange,
  children,
}: {
  projectId: number;
  preference: string;
  title: string;
  open: boolean;
  trigger: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => boolean | void;
  children: ReactNode;
}) {
  const wide = useSyncExternalStore(subscribe, getWide, getServerWide);
  const id = useId();
  const { user } = useAuth();
  const { tenant } = useTenant();
  const pane = useResizablePaneWidth(
    `syncnesto:inspector-width:${user?.demo?.id ?? "normal"}:${user?.id}:${tenant?.id}:${projectId}:${preference}`,
    widths,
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
            preference={`${projectId}:${preference}`}
            onInteractOutside={protectContent}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!getWide()) restoreFocus();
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
            style={{ "--inspector-width": `${pane.width}px` } as CSSProperties}
            className="sticky top-2 flex max-h-[calc(100dvh-3rem)] w-[var(--inspector-width)] max-w-[45%] min-w-0 shrink-0 flex-col rounded-md border bg-background"
            onKeyDown={inlineEscape}
          >
            <Button
              ref={closeButton}
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="詳細を閉じる"
              className="absolute top-2 right-2 z-20"
              onClick={close}
            >
              <XIcon aria-hidden />
            </Button>
            <CommentPaneResizeHandle
              {...pane}
              pane={id}
              bounds={widths}
              label="詳細ペインの幅"
            />
            <div ref={placeContent} className="contents [&>div]:contents" />
          </aside>
        )
      )}
      {open &&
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
