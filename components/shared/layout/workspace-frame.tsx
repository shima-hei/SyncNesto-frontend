import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const region = {
  dashboard: "gap-4",
  collection: "gap-3",
  workspace: "min-h-0 overflow-hidden",
  document: "mx-auto w-full max-w-[56rem] gap-4",
  detail: "gap-4",
  settings: "mx-auto w-full max-w-[60rem] gap-4",
} as const;

export type WorkspaceTemplate = keyof typeof region;

export function WorkspaceFrame({
  template,
  navigation,
  header,
  toolbar,
  inspector,
  children,
  className,
  contentClassName,
}: {
  template: WorkspaceTemplate;
  navigation?: ReactNode;
  header?: ReactNode;
  toolbar?: ReactNode;
  inspector?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      data-workspace-template={template}
      className={cn(
        "flex min-w-0 flex-1 flex-col min-[1024px]:flex-row",
        className,
      )}
    >
      {navigation}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          region[template],
          contentClassName,
        )}
      >
        {header}
        {toolbar}
        {children}
      </div>
      {inspector}
    </div>
  );
}

export function WorkspaceToolbar({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-h-9 min-w-0 flex-wrap items-center gap-2"
    >
      {children}
    </div>
  );
}
