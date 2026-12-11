"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { XIcon } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import {
  CommentPaneResizeHandle,
  useResizablePaneWidth,
} from "@/components/shared/comments/comment-pane-resize";

import {
  Sheet,
  SheetContent,
  SheetClose,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

const subscribe = (notify: () => void) => {
  const media = window.matchMedia("(max-width: 1199px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const snapshot = () => window.matchMedia("(max-width: 1199px)").matches;
const serverSnapshot = () => false;

const paneWidths = { initial: 384, min: 320, max: 560 };

export function DesignInspector({
  active,
  projectId,
  targetLabel,
  onClose,
  onChange,
  children,
}: {
  projectId: number;
  targetLabel?: string;
  active: "patterns" | "comments" | "requirements" | null;
  onClose: () => void;
  onChange: (value: "patterns" | "comments" | "requirements") => void;
  children: ReactNode;
}) {
  const overlay = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const { user } = useAuth();
  const { tenant } = useTenant();
  const paneId = useId();
  const width = useResizablePaneWidth(
    `syncnesto:test-design-inspector:${user?.demo?.id ?? "normal"}:${user?.id}:${tenant?.id}:${projectId}`,
    paneWidths,
  );
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const placeContent = useCallback((host: HTMLDivElement | null) => {
    if (!host) return;
    // Keep the same subtree while moving it between the inline pane and sheet.
    if (!content.current) {
      content.current = document.createElement("div");
      setContentNode(content.current);
    }
    host.appendChild(content.current);
  }, []);
  useEffect(() => {
    if (!active || overlay) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && panel.current?.contains(focused))
      return;
    if (focused instanceof HTMLElement) opener.current = focused;
    const frame = requestAnimationFrame(() =>
      panel.current
        ?.querySelector<HTMLButtonElement>(
          'button[aria-label="補助ペインを閉じる"]',
        )
        ?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [active, overlay]);
  const title =
    active === "patterns"
      ? "パターン"
      : active === "comments"
        ? "コメント"
        : "関連要件";
  const navigation = (
    <Tabs
      value={active ?? "patterns"}
      onValueChange={(value) =>
        onChange(value as "patterns" | "comments" | "requirements")
      }
    >
      <TabsList variant="line" aria-label="Inspectorの種類">
        <TabsTrigger value="patterns">パターン</TabsTrigger>
        <TabsTrigger value="comments">コメント</TabsTrigger>
        <TabsTrigger value="requirements">関連要件</TabsTrigger>
      </TabsList>
    </Tabs>
  );
  const close = () => {
    onClose();
    requestAnimationFrame(() =>
      (opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLElement>(
            '[role="grid"][aria-label="itemsの表"]',
          )
      )?.focus({ preventScroll: true }),
    );
  };
  const onInlineEscape = (event: KeyboardEvent) => {
    if (
      !overlay &&
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
    ) {
      event.stopPropagation();
      close();
    }
  };
  return (
    <>
      {overlay ? (
        <Sheet
          open={Boolean(active)}
          onOpenChange={(open) => {
            if (!open) onClose();
          }}
        >
          <SheetContent
            className="data-[side=right]:w-[min(640px,95vw)] data-[side=right]:sm:max-w-none"
            showCloseButton={false}
            onOpenAutoFocus={() => {
              opener.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus({ preventScroll: true });
            }}
            onInteractOutside={(event) => {
              if (
                event.target instanceof Node &&
                content.current?.contains(event.target)
              ) {
                event.preventDefault();
              }
            }}
          >
            <SheetClose asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="補助ペインを閉じる"
                className="absolute top-3 right-3"
              >
                <XIcon aria-hidden />
              </Button>
            </SheetClose>
            <SheetHeader className="pe-12">
              <SheetTitle>
                {title}
                {targetLabel ? ` · ${targetLabel}` : ""}
              </SheetTitle>
              <SheetDescription>
                選択した対象の情報を確認・編集します。
              </SheetDescription>
            </SheetHeader>
            <div className="px-4">{navigation}</div>
            <div
              ref={placeContent}
              className="min-h-0 flex-1 overflow-auto px-4 pb-4"
            />
          </SheetContent>
        </Sheet>
      ) : (
        <aside
          ref={panel}
          id={paneId}
          aria-label={title}
          hidden={!active}
          style={{ "--inspector-width": `${width.width}px` } as CSSProperties}
          className="sticky top-2 ml-2 w-[var(--inspector-width)] max-w-[45%] shrink-0 border-l pl-3"
          onKeyDown={onInlineEscape}
        >
          <div className="sticky top-0 z-30 mb-3 flex items-center justify-between border-b bg-background pb-2">
            <h2 className="text-sm font-semibold">
              {title}
              {targetLabel ? ` · ${targetLabel}` : ""}
            </h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="補助ペインを閉じる"
              onClick={close}
            >
              <XIcon />
            </Button>
          </div>
          <div
            ref={placeContent}
            className="max-h-[calc(100dvh-7rem)] min-w-0 overflow-auto pb-3"
          />
          <CommentPaneResizeHandle
            {...width}
            pane={paneId}
            bounds={paneWidths}
            label="テスト設計の補助ペインの幅"
          />
        </aside>
      )}
      {contentNode &&
        createPortal(
          <div onKeyDown={onInlineEscape}>{children}</div>,
          contentNode,
        )}
    </>
  );
}
