"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
import {
  ChevronDownIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PinIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  clampSidebarWidth,
  createPeekTimer,
  peekDelays,
  sidebarMode,
  sidebarWidths,
  useSidebarPreference,
  type SidebarPreference,
} from "./context-sidebar-preference";

type Destination = {
  href: string;
  current?: "page" | "location";
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
};

export type ContextNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
} & (
  | (Destination & { content?: never; active?: never })
  | {
      content: ReactNode;
      active?: boolean;
      destination?: Destination;
      href?: never;
    }
);

export type ContextSidebarHandle = {
  reveal: (branchId: string) => void;
  dismiss: () => void;
};
type Peek = { id: string; explicit: boolean };

const navLink =
  "flex min-h-9 min-w-0 items-center gap-2 rounded-md border-s-2 border-transparent px-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const selected =
  "border-s-primary bg-accent font-semibold text-accent-foreground";
const blockingLayer =
  '[data-slot="dialog-content"][data-state="open"],[data-slot="sheet-content"][data-state="open"],[data-slot="popover-content"][data-state="open"],[role="menu"][data-state="open"]';

const narrowQuery = "(width < 1024px)";
const wideQuery = "(width >= 1440px)";
const hoverQuery = "(hover: hover) and (pointer: fine)";

function subscribeSize(listener: () => void) {
  const queries = [matchMedia(narrowQuery), matchMedia(wideQuery)];
  for (const query of queries) query.addEventListener("change", listener);
  return () => {
    for (const query of queries) query.removeEventListener("change", listener);
  };
}

function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function readHash() {
  return window.location.hash;
}

function readSize() {
  return matchMedia(narrowQuery).matches
    ? "narrow"
    : matchMedia(wideQuery).matches
      ? "wide"
      : "medium";
}

export function ContextSidebar({
  label,
  items,
  scope,
  locationKey,
  previousMode,
  previousWidth,
  hoverDisabled,
  sticky,
  sidebarRef,
}: {
  label: string;
  items: readonly ContextNavItem[];
  scope: string;
  locationKey?: string;
  previousMode?: SidebarPreference;
  previousWidth?: number;
  hoverDisabled?: boolean;
  sticky?: boolean;
  sidebarRef?: Ref<ContextSidebarHandle>;
}) {
  const size = useSyncExternalStore(subscribeSize, readSize, () => "medium");
  const preference = useSidebarPreference(scope, previousMode, previousWidth);
  const [localMode, setLocalMode] = useState<SidebarPreference>();
  const [localWidth, setLocalWidth] = useState<number>();
  const mode = sidebarMode(
    size === "narrow",
    size === "wide",
    localMode ?? preference.mode,
  );
  const [mobile, setMobile] = useState(false);
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [peek, setPeek] = useState<Peek>();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [timer] = useState(createPeekTimer);
  const root = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const pinTrigger = useRef<HTMLButtonElement>(null);
  const pointerOver = useRef(false);
  const suppressHover = useRef<string | undefined>(undefined);
  const resize = useRef<{ x: number; width: number } | undefined>(undefined);
  const [dragWidth, setDragWidth] = useState<number>();
  const width = dragWidth ?? localWidth ?? preference.width;
  const uid = useId();

  const [previousLocation, setPreviousLocation] = useState({
    locationKey,
    mode,
  });
  if (
    previousLocation.locationKey !== locationKey ||
    previousLocation.mode !== mode
  ) {
    setPreviousLocation({ locationKey, mode });
    setPeek(undefined);
    setMobile(false);
  }
  useEffect(() => () => timer.cancel(), [timer, locationKey, mode]);

  function save(nextMode: SidebarPreference, nextWidth = width) {
    setLocalMode(nextMode);
    setLocalWidth(nextWidth);
    preference.save(nextMode, nextWidth);
  }

  function closePeek(restore: boolean) {
    timer.cancel();
    if (restore && peek) {
      const trigger = triggers.current.get(peek.id);
      suppressHover.current = trigger?.matches(":hover") ? peek.id : undefined;
      trigger?.focus({ preventScroll: true });
    }
    setPeek(undefined);
  }

  useEffect(() => {
    if (!peek) return;
    const pointerDown = (event: PointerEvent) => {
      if (
        !(event.target instanceof Element) ||
        document.querySelector(blockingLayer)
      )
        return;
      if (
        root.current?.contains(event.target) ||
        event.target.closest(blockingLayer)
      )
        return;
      timer.cancel();
      setPeek(undefined);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        document.querySelector(blockingLayer) ||
        (event.target instanceof Element &&
          event.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      timer.cancel();
      const trigger = triggers.current.get(peek.id);
      suppressHover.current = trigger?.matches(":hover") ? peek.id : undefined;
      trigger?.focus({ preventScroll: true });
      setPeek(undefined);
    };
    document.addEventListener("pointerdown", pointerDown, true);
    // The workspace may also handle Escape. Consume it here while peek owns it.
    document.addEventListener("keydown", keyDown, true);
    return () => {
      document.removeEventListener("pointerdown", pointerDown, true);
      document.removeEventListener("keydown", keyDown, true);
    };
  }, [peek, timer]);

  useImperativeHandle(
    sidebarRef,
    () => ({
      reveal(id) {
        timer.cancel();
        setExpanded((value) => ({ ...value, [id]: true }));
        if (mode === "narrow") setMobile(true);
        if (mode === "compact") setPeek({ id, explicit: true });
      },
      dismiss() {
        timer.cancel();
        setPeek(undefined);
        setMobile(false);
      },
    }),
    [mode, timer],
  );

  function scheduleClose() {
    timer.cancel();
    if (!peek || peek.explicit) return;
    timer.after(peekDelays.close, () => {
      if (
        !pointerOver.current &&
        !panel.current?.contains(document.activeElement) &&
        !document.querySelector(blockingLayer)
      )
        setPeek(undefined);
    });
  }

  function links(compact: boolean) {
    return (
      <nav
        aria-label={label}
        className={cn(
          compact
            ? "flex min-h-0 flex-1 flex-col"
            : "min-h-0 flex-1 overflow-auto overscroll-contain",
        )}
      >
        <ul
          className={cn(
            "min-w-0 space-y-1 py-1",
            compact ? "px-[5px]" : "px-2",
          )}
        >
          {items.map((item) => {
            const { id, label: name, icon: Icon } = item;
            const current =
              item.href !== undefined
                ? item.href.startsWith("#") && item.href === hash
                  ? "location"
                  : item.current
                : item.destination?.current;
            const branch = item.href === undefined;
            const open =
              branch &&
              (compact
                ? peek?.id === id
                : (expanded[id] ?? Boolean(item.active)));
            const panelId = `${uid}-${id}`;
            const active = branch ? item.active : current;
            if (!branch) {
              return (
                <li key={id}>
                  <a
                    href={item.href}
                    onClick={(event) => {
                      item.onClick?.(event);
                      if (
                        !event.defaultPrevented &&
                        mobile &&
                        item.href.startsWith("#")
                      )
                        setMobile(false);
                    }}
                    aria-current={current}
                    aria-label={compact ? name : undefined}
                    title={compact ? name : undefined}
                    className={cn(
                      navLink,
                      compact && "size-9 justify-center px-0",
                      active && selected,
                    )}
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {!compact && <span className="truncate">{name}</span>}
                  </a>
                </li>
              );
            }
            return (
              <li key={id}>
                <button
                  ref={(node) => {
                    if (node) triggers.current.set(id, node);
                    else triggers.current.delete(id);
                  }}
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  aria-label={compact ? name : undefined}
                  title={compact ? name : undefined}
                  className={cn(
                    navLink,
                    compact
                      ? "size-9 justify-center px-0"
                      : "w-full text-start",
                    active && selected,
                  )}
                  onPointerEnter={(event) => {
                    if (
                      !compact ||
                      event.pointerType !== "mouse" ||
                      event.buttons ||
                      hoverDisabled ||
                      suppressHover.current === id ||
                      !matchMedia(hoverQuery).matches ||
                      peek?.explicit ||
                      panel.current?.contains(document.activeElement)
                    )
                      return;
                    timer.after(peekDelays.open, () => {
                      if (!document.querySelector(blockingLayer))
                        setPeek({ id, explicit: false });
                    });
                  }}
                  onPointerLeave={() => {
                    if (suppressHover.current === id)
                      suppressHover.current = undefined;
                    if (compact) {
                      timer.cancel();
                      scheduleClose();
                    }
                  }}
                  onClick={() => {
                    timer.cancel();
                    if (!compact) {
                      setExpanded((value) => ({ ...value, [id]: !open }));
                    } else if (peek?.id === id && peek.explicit) {
                      closePeek(true);
                    } else {
                      setPeek({ id, explicit: true });
                    }
                  }}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {!compact && (
                    <>
                      <span className="flex-1 truncate">{name}</span>
                      <ChevronDownIcon
                        aria-hidden
                        className={cn("size-3", !open && "-rotate-90")}
                      />
                    </>
                  )}
                </button>
                <div
                  id={panelId}
                  hidden={!open}
                  ref={compact && open ? panel : undefined}
                  className={cn(
                    "min-w-0",
                    compact &&
                      "absolute inset-y-0 left-full z-30 w-(--context-sidebar-width) overflow-auto overscroll-contain rounded-e-md border bg-popover text-popover-foreground shadow-lg",
                    !compact && "ms-3 border-s ps-2",
                  )}
                  onPointerEnter={() => {
                    if (compact) timer.cancel();
                  }}
                  onBlur={(event) => {
                    if (
                      compact &&
                      !event.currentTarget.contains(event.relatedTarget)
                    )
                      scheduleClose();
                  }}
                >
                  {compact && open && (
                    <div className="sticky top-0 z-10 flex min-h-10 items-center gap-1 border-b bg-popover px-2">
                      <span className="mr-auto truncate text-sm font-semibold">
                        {name}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="サイドバーを固定"
                        onClick={() => {
                          setExpanded((value) => ({ ...value, [id]: true }));
                          closePeek(false);
                          save("pinned");
                          pinTrigger.current?.focus();
                        }}
                      >
                        <PinIcon />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="一時展開を閉じる"
                        onClick={() => closePeek(true)}
                      >
                        <XIcon />
                      </Button>
                    </div>
                  )}
                  {item.destination && (
                    <a
                      href={item.destination.href}
                      onClick={item.destination.onClick}
                      aria-current={item.destination.current}
                      className={cn(navLink, current && selected)}
                    >
                      {name}を開く
                    </a>
                  )}
                  {item.content}
                </div>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  if (!items.length) return null;
  if (mode === "narrow") {
    return (
      <div className="shrink-0 border-b bg-background px-2 py-1">
        <Sheet open={mobile} onOpenChange={setMobile}>
          <SheetTrigger asChild>
            <Button type="button" size="sm" variant="ghost">
              <PanelLeftOpenIcon /> {label}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="gap-1"
            aria-describedby={undefined}
            onClick={(event) => {
              if (event.defaultPrevented || !(event.target instanceof Element))
                return;
              if (event.target.closest('a[href^="#"]')) setMobile(false);
            }}
          >
            <SheetTitle className="px-3 py-4 pr-12">{label}</SheetTitle>
            {links(false)}
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  const compact = mode === "compact";
  return (
    <aside
      ref={root}
      data-context-sidebar={mode}
      className={cn(
        "relative z-20 flex min-h-0 shrink-0 flex-col border-e bg-background",
        sticky && "sticky top-12 max-h-[calc(100dvh-3rem)] self-start",
      )}
      style={
        {
          width: compact ? 48 : width,
          "--context-sidebar-width": `${Math.max(232, width)}px`,
        } as CSSProperties
      }
      onPointerEnter={() => {
        pointerOver.current = true;
      }}
      onPointerLeave={() => {
        pointerOver.current = false;
        suppressHover.current = undefined;
        scheduleClose();
      }}
    >
      <div
        className={cn(
          "flex min-h-10 shrink-0 items-center border-b",
          compact ? "justify-center" : "justify-between px-2",
        )}
      >
        {!compact && (
          <span className="truncate text-sm font-semibold">{label}</span>
        )}
        <Button
          ref={pinTrigger}
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={compact ? "サイドバーを展開" : "サイドバーを折りたたむ"}
          title={compact ? "サイドバーを展開" : "サイドバーを折りたたむ"}
          onClick={() => {
            closePeek(false);
            save(compact ? "pinned" : "compact");
          }}
        >
          {compact ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
        </Button>
      </div>
      {links(compact)}
      {!compact && (
        <div
          role="separator"
          aria-label="サイドバーの幅"
          aria-orientation="vertical"
          aria-valuemin={sidebarWidths.min}
          aria-valuemax={sidebarWidths.max}
          aria-valuenow={width}
          tabIndex={0}
          className="absolute inset-y-0 end-0 w-2 cursor-col-resize touch-none bg-transparent hover:bg-primary/20 focus-visible:bg-primary/30 focus-visible:outline-none"
          onKeyDown={(event) => {
            const step =
              event.key === "ArrowLeft"
                ? -8
                : event.key === "ArrowRight"
                  ? 8
                  : 0;
            if (!step) return;
            event.preventDefault();
            save("pinned", clampSidebarWidth(width + step));
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            resize.current = { x: event.clientX, width };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (resize.current)
              setDragWidth(
                clampSidebarWidth(
                  resize.current.width + event.clientX - resize.current.x,
                ),
              );
          }}
          onPointerUp={(event) => {
            const start = resize.current;
            resize.current = undefined;
            setDragWidth(undefined);
            if (start)
              save(
                "pinned",
                clampSidebarWidth(start.width + event.clientX - start.x),
              );
          }}
          onLostPointerCapture={() => {
            resize.current = undefined;
            setDragWidth(undefined);
          }}
        />
      )}
    </aside>
  );
}
