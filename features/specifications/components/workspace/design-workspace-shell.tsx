"use client";

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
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
}: {
  label: string;
  explorer?: ReactNode;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  inspector?: ReactNode;
  overlay?: ReactNode;
  workspaceRef?: RefObject<HTMLElement | null>;
  expanded?: boolean;
}) {
  const owned = useRef<HTMLElement>(null);
  const ref = workspaceRef ?? owned;
  useLayoutEffect(() => {
    const section = ref.current;
    if (!section || expanded) return;
    function measure() {
      if (!section) return;
      const top = section.getBoundingClientRect().top + window.scrollY;
      section.style.height = `${Math.max(320, Math.floor(window.innerHeight - top - 12))}px`;
    }
    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    if (section.parentElement) observer.observe(section.parentElement);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      section.style.removeProperty("height");
    };
  }, [expanded, ref]);
  return (
    <section
      ref={ref}
      aria-label={label}
      data-design-workspace=""
      className={cn(
        "relative isolate flex min-h-0 min-w-0 overflow-hidden rounded-md border bg-background",
        expanded ? "flex-1" : "h-[max(320px,calc(100dvh-17rem))]",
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
  hidden = false,
  actions,
  search,
  views,
  classification,
  children,
}: {
  title: string;
  hidden?: boolean;
  actions?: ReactNode;
  search?: ReactNode;
  views: ReactNode;
  classification?: ReactNode;
  children?: ReactNode;
}) {
  if (hidden) return null;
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
