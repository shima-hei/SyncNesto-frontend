import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DesignListGrid({
  label,
  viewport,
  table,
  children,
}: {
  label: string;
  viewport?: ComponentProps<"div">;
  table?: ComponentProps<"table">;
  children: ReactNode;
}) {
  return (
    <div
      {...viewport}
      data-design-grid=""
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-md border focus-visible:outline-2 focus-visible:outline-ring",
        viewport?.className,
      )}
    >
      <table
        {...table}
        className={cn(
          "border-separate border-spacing-0 text-left text-sm [&_thead_th]:border-b [&_tr>*:not(:last-child)]:border-e",
          table?.className,
        )}
      >
        {children}
      </table>
    </div>
  );
}
