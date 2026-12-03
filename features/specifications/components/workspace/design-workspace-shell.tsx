import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

export function DesignWorkspaceShell({
  label,
  explorer,
  header,
  children,
  footer,
  inspector,
  overlay,
  workspaceRef,
  expanded = false,
  contentHeight = false,
}: {
  label: string;
  explorer?: ReactNode;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  inspector?: ReactNode;
  overlay?: ReactNode;
  workspaceRef?: Ref<HTMLElement>;
  expanded?: boolean;
  contentHeight?: boolean;
}) {
  return (
    <section
      ref={workspaceRef}
      aria-label={label}
      data-design-workspace=""
      className={cn(
        "relative isolate flex min-h-0 min-w-0 overflow-hidden rounded-md border bg-background",
        expanded
          ? "flex-1"
          : !contentHeight && "h-[max(320px,calc(100dvh-17rem))]",
      )}
    >
      {explorer}
      <div
        data-workspace-main=""
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {header}
        {children}
        {footer}
      </div>
      {inspector}
      {overlay}
    </section>
  );
}

export function DesignWorkspaceHeader({
  title,
  summary,
  actions,
  back,
  className,
}: {
  title: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
  className?: string;
}) {
  return (
    <header
      data-workspace-header=""
      className={cn(
        "flex min-h-11 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b bg-background px-3 py-1",
        className,
      )}
    >
      {back}
      <div className="flex min-w-0 flex-auto items-baseline gap-2">
        <h1 className="min-w-0 truncate text-sm font-semibold sm:text-lg">
          {title}
        </h1>
        {summary && (
          <div className="shrink-0 text-xs text-muted-foreground">
            {summary}
          </div>
        )}
      </div>
      {actions && (
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {actions}
        </div>
      )}
    </header>
  );
}

export function DesignExplorer({
  title,
  actions,
  search,
  views,
  classification,
  children,
}: {
  title: string;
  actions?: ReactNode;
  search?: ReactNode;
  views: ReactNode;
  classification?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <nav aria-label={title} data-design-explorer="" className="space-y-2">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h2 className="truncate px-1 text-sm font-semibold">{title}</h2>
        {actions && (
          <div className="flex shrink-0 items-center gap-1">{actions}</div>
        )}
      </div>
      {search}
      {views}
      {classification}
      {children}
    </nav>
  );
}
