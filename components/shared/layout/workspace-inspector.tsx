"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function WorkspaceInspector({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  contentKey,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
  contentKey?: string;
  onCloseAutoFocus?: ComponentProps<typeof SheetContent>["onCloseAutoFocus"];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "gap-0",
          "data-[side=right]:w-full data-[side=right]:max-w-[min(52rem,100%)]",
        )}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <header className="shrink-0 border-b px-4 py-3 pr-14 sm:px-6 sm:pr-14">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="mt-1">{description}</SheetDescription>
          {actions}
        </header>
        <div
          key={contentKey}
          className="min-h-0 flex-1 space-y-4 overflow-auto overscroll-contain p-4 sm:p-6"
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
