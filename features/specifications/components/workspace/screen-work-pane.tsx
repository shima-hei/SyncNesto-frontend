"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { XIcon } from "lucide-react";
import { CommentPaneResizeHandle } from "@/components/shared/comments/comment-pane-resize";
import { useInspectorContent } from "@/components/shared/detail/use-inspector-content";
import {
  protectComposition,
  useWorkPaneWidth,
} from "@/components/shared/detail/use-work-pane-width";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

type Props = {
  projectId: number;
  preference: string;
  title: string;
  busy?: boolean;
  close: () => void;
  children: ReactNode;
};

export function ScreenWorkPane({
  projectId,
  preference,
  title,
  busy,
  close,
  children,
}: Props) {
  const mobile = useIsMobile();
  const heading = useId();
  const desktopPane = useRef<HTMLElement>(null);
  const titleElement = useRef<HTMLHeadingElement>(null);
  const location = useRef<HTMLSpanElement>(null);
  const { contentNode, placeContent, protectContent } = useInspectorContent();
  const [available, setAvailable] = useState<number>();
  const overlay = mobile || (available !== undefined && available < 740);
  const max =
    available === undefined
      ? 560
      : Math.max(360, Math.min(560, available - 380));
  const size = useWorkPaneWidth(projectId, preference, {
    min: 360,
    initial: Math.min(400, max),
    max,
  });

  useLayoutEffect(() => {
    const container = location.current?.parentElement;
    if (!container) return;
    const main =
      container.querySelector(":scope > [data-workspace-main]") ??
      container.firstElementChild;
    if (!main) return;
    // The explorer and diagram inspector share this space with the form.
    const measure = () =>
      setAvailable(
        Math.floor(
          main.getBoundingClientRect().width +
            (desktopPane.current?.getBoundingClientRect().width ?? 0),
        ),
      );
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    measure();
    return () => observer.disconnect();
  }, [overlay]);

  useEffect(() => {
    const pane = desktopPane.current;
    if (pane && !pane.contains(document.activeElement))
      titleElement.current?.focus({ preventScroll: true });
  }, [overlay]);
  function dismiss(event: KeyboardEvent) {
    if (
      overlay ||
      event.key !== "Escape" ||
      event.defaultPrevented ||
      busy ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }
  const content = (
    <div ref={placeContent} className="contents [&>div]:contents" />
  );
  const closeButton = (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={`${title}を閉じる`}
      disabled={busy}
      onClick={close}
    >
      <XIcon />
    </Button>
  );
  return (
    <>
      <span ref={location} hidden />
      {overlay ? (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open && !busy) close();
          }}
        >
          <SheetContent
            className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[420px]"
            showCloseButton={false}
            onEscapeKeyDown={protectComposition}
            onInteractOutside={protectContent}
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <header className="flex items-center justify-between border-b px-4 py-2">
              <SheetTitle>{title}</SheetTitle>
              {closeButton}
            </header>
            {content}
          </SheetContent>
        </Sheet>
      ) : (
        <aside
          ref={desktopPane}
          id={size.pane}
          style={{ width: size.width }}
          role="dialog"
          aria-labelledby={heading}
          className="relative z-10 flex h-full min-h-0 shrink-0 flex-col border-l bg-background"
          onKeyDown={dismiss}
        >
          <CommentPaneResizeHandle {...size} label={`${title}の幅`} />
          <header className="flex shrink-0 items-center justify-between border-b px-4 py-2">
            <h2
              ref={titleElement}
              tabIndex={-1}
              id={heading}
              className="text-sm font-semibold"
            >
              {title}
            </h2>
            {closeButton}
          </header>
          {content}
        </aside>
      )}
      {contentNode &&
        createPortal(
          <div className="contents" onKeyDown={dismiss}>
            {children}
          </div>,
          contentNode,
        )}
    </>
  );
}
