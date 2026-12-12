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

/** Keep search and active filters available while row actions replace view controls. */
export function GridSelectionToolbar({
  search,
  selection,
  selected,
  children,
}: {
  search: ReactNode;
  selection: ReactNode;
  selected: boolean;
  children: ReactNode;
}) {
  return (
    <div className="@container/selection min-w-0 shrink-0">
      <GridToolbar className="grid grid-cols-1 @3xl/selection:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 items-center gap-2">{search}</div>
        <div className="grid h-9 min-w-0 items-center">
          {!selected && (
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1 [&>*]:shrink-0">
              {children}
            </div>
          )}
          {selection}
        </div>
      </GridToolbar>
    </div>
  );
}
