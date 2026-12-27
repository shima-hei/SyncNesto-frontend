"use client";

import {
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
import { useInspectorContent } from "@/components/shared/detail/use-inspector-content";
import { GridMenuContainer } from "@/components/shared/grids/grid-context-menu";
import { Maximize2Icon, Minimize2Icon, XIcon } from "lucide-react";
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
  const narrow = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [expanded, setExpanded] = useState(false);
  if (!active && expanded) setExpanded(false);
  const overlay = narrow || expanded;
  const { user } = useAuth();
  const { tenant } = useTenant();
  const paneId = useId();
  const width = useResizablePaneWidth(
    `syncnesto:test-design-inspector:${user?.demo?.id ?? "normal"}:${user?.id}:${tenant?.id}:${projectId}`,
    paneWidths,
  );
  const panel = useRef<HTMLElement>(null);
  const enlarge = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { contentNode, placeContent, protectContent } = useInspectorContent();
  useEffect(() => {
    if (!active || overlay) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && panel.current?.contains(focused))
      return;
    if (focused instanceof HTMLElement && focused !== document.body)
      opener.current = focused;
    const frame = requestAnimationFrame(() => {
      // Keep focus if a control received it while the pane was opening.
      if (
        document.activeElement !== focused &&
        document.activeElement !== document.body
      )
        return;
      panel.current
        ?.querySelector<HTMLButtonElement>(
          'button[aria-label="補助ペインを閉じる"]',
        )
        ?.focus({ preventScroll: true });
    });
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
            className={
              expanded
                ? "data-[side=right]:w-[min(1280px,95vw)] data-[side=right]:sm:max-w-none"
                : "data-[side=right]:w-[min(640px,95vw)] data-[side=right]:sm:max-w-none"
            }
            showCloseButton={false}
            onEscapeKeyDown={(event) => {
              // Sheetは子のキー処理より先にEscapeを受け取る。最初のEscは編集中の値だけを取り消す。
              if (
                event.target instanceof HTMLElement &&
                event.target.hasAttribute("data-design-editing")
              )
                event.preventDefault();
            }}
            onOpenAutoFocus={() => {
              if (!expanded)
                opener.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              (enlarge.current?.closest("aside:not([hidden])")
                ? enlarge.current
                : opener.current
              )?.focus({ preventScroll: true });
            }}
            onInteractOutside={protectContent}
          >
            <SheetClose asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="補助ペインを閉じる"
                data-return-focus-default=""
                className="absolute top-3 right-3"
              >
                <XIcon aria-hidden />
              </Button>
            </SheetClose>
            {expanded && !narrow && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="並列表示に戻す"
                title="並列表示に戻す"
                className="absolute top-3 right-12"
                onClick={() => setExpanded(false)}
              >
                <Minimize2Icon aria-hidden />
              </Button>
            )}
            <SheetHeader className={expanded ? "pe-24" : "pe-12"}>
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
            <h2 className="min-w-0 flex-1 text-sm font-semibold">
              {title}
              {targetLabel ? ` · ${targetLabel}` : ""}
            </h2>
            <Button
              ref={enlarge}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="補助ペインを拡大"
              title="補助ペインを拡大"
              onClick={() => setExpanded(true)}
            >
              <Maximize2Icon aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="補助ペインを閉じる"
              data-return-focus-default=""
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
          <GridMenuContainer.Provider value={overlay ? contentNode : null}>
            <div onKeyDown={onInlineEscape}>{children}</div>
          </GridMenuContainer.Provider>,
          contentNode,
        )}
    </>
  );
}
