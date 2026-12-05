import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function GridToolbar({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      data-grid-toolbar=""
      role={label ? "group" : undefined}
      aria-label={label}
      className={cn(
        "flex min-w-0 shrink-0 flex-wrap items-center gap-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
