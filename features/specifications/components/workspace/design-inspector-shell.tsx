import type { ComponentProps, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { DiagramWorkspacePane } from "./diagram-workspace-pane";

export function DesignInspectorPane(
  props: Omit<ComponentProps<typeof DiagramWorkspacePane>, "side">,
) {
  return (
    <DiagramWorkspacePane
      {...props}
      side="right"
      className={cn(
        "flex min-w-56 max-w-[min(42%,38rem)] shrink-0 flex-col overflow-hidden border-l bg-background",
        "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:max-w-[calc(100%-32px)] max-lg:shadow-lg lg:relative",
        props.className,
      )}
    />
  );
}

export function DesignInspectorContent({
  title,
  titleRef,
  back,
  close,
  scrollRef,
  onFocusCapture,
  children,
}: {
  title: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  back?: ReactNode;
  close: ReactNode;
  scrollRef?: Ref<HTMLDivElement>;
  onFocusCapture?: ComponentProps<"div">["onFocusCapture"];
  children: ReactNode;
}) {
  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-1 border-b px-3 py-1">
        {back}
        <h2
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className="mr-auto min-w-0 truncate text-xs font-semibold text-muted-foreground"
        >
          {title}
        </h2>
        {close}
      </header>
      <div
        ref={scrollRef}
        data-inspector-scroll=""
        onFocusCapture={onFocusCapture}
        className="min-h-0 min-w-0 flex-1 space-y-3 overflow-auto overscroll-contain p-3"
      >
        {children}
      </div>
    </>
  );
}
