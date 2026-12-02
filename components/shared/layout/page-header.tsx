import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  metadata?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
  compact?: boolean;
};

export function PageHeader({
  title,
  description,
  metadata,
  actions,
  back,
  compact,
}: PageHeaderProps) {
  return (
    <header className="@container/page-header min-w-0">
      <div className="flex min-w-0 flex-col gap-3 @min-[40rem]/page-header:flex-row @min-[40rem]/page-header:items-start @min-[40rem]/page-header:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-2">
            {back}
            <h1
              className={cn(
                "min-w-0 font-semibold tracking-tight wrap-anywhere",
                compact ? "text-lg" : "text-2xl text-balance",
              )}
            >
              {title}
            </h1>
          </div>
          {description ? (
            <p className="text-sm text-muted-foreground break-words">
              {description}
            </p>
          ) : null}
          {metadata}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
