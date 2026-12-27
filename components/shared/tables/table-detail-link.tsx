import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function TableDetailLink({
  href,
  label,
  secondary,
  leading,
  "data-list-return": returnKey,
  onNavigate,
  className,
}: {
  href: string;
  label: string;
  secondary?: string;
  leading?: ReactNode;
  "data-list-return"?: string;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      data-list-return={returnKey}
      onNavigate={onNavigate}
      className={cn(
        "flex w-64 max-w-[60vw] items-center gap-2 rounded-sm hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        returnKey && "scroll-m-2",
        className,
      )}
    >
      {leading}
      <span className="flex min-w-0 flex-col">
        <span title={label} className="truncate font-medium">
          {label}
        </span>
        {secondary && (
          <span
            title={secondary}
            className="truncate text-xs text-muted-foreground"
          >
            {secondary}
          </span>
        )}
      </span>
    </Link>
  );
}
