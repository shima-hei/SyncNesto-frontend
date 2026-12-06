"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

type Props = {
  title: string;
  busy?: boolean;
  close: () => void;
  children: ReactNode;
};

export function ScreenWorkPane({ title, busy, close, children }: Props) {
  const mobile = useIsMobile();
  const heading = useId();
  const desktopPane = useRef<HTMLElement>(null);
  const titleElement = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const pane = desktopPane.current;
    if (pane && !pane.contains(document.activeElement))
      titleElement.current?.focus({ preventScroll: true });
  }, [mobile]);
  if (mobile)
    return (
      <Sheet
        open
        onOpenChange={(open) => {
          if (!open && !busy) close();
        }}
      >
        <SheetContent
          className="w-full gap-0 sm:max-w-[420px]"
          showCloseButton={false}
        >
          <header className="flex items-center justify-between border-b px-4 py-2">
            <SheetTitle>{title}</SheetTitle>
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
          </header>
          {children}
        </SheetContent>
      </Sheet>
    );
  return (
    <aside
      ref={desktopPane}
      role="dialog"
      aria-labelledby={heading}
      className="z-10 flex h-full min-h-0 w-[clamp(360px,28vw,420px)] shrink-0 flex-col border-l bg-background"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || busy) return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <header className="flex shrink-0 items-center justify-between border-b px-4 py-2">
        <h2
          ref={titleElement}
          tabIndex={-1}
          id={heading}
          className="text-sm font-semibold"
        >
          {title}
        </h2>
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
      </header>
      {children}
    </aside>
  );
}
