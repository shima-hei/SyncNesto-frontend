"use client";

import { useId, type ComponentProps, type CSSProperties } from "react";
import { XIcon } from "lucide-react";
import { SheetClose, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { cn } from "@/lib/utils";
import {
  CommentPaneResizeHandle,
  useResizablePaneWidth,
} from "@/components/shared/comments/comment-pane-resize";

const inspectorWidths = { initial: 640, min: 440, max: 880 };

export function InspectorSheetContent({
  preference,
  previousPreference,
  closeLabel,
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof SheetContent>, "side" | "id" | "style"> & {
  preference: string;
  previousPreference?: string;
  closeLabel?: string;
}) {
  const id = useId();
  const { user } = useAuth();
  const prefix = `syncnesto:inspector:${user?.id ?? "default"}:`;
  const width = useResizablePaneWidth(
    prefix + preference,
    inspectorWidths,
    previousPreference && prefix + previousPreference,
  );
  return (
    <SheetContent
      {...props}
      showCloseButton={false}
      id={id}
      className={cn(
        "gap-0 data-[side=right]:w-full data-[side=right]:sm:w-[min(var(--inspector-width),calc(100vw-2rem))] data-[side=right]:sm:max-w-none",
        className,
      )}
      style={{ "--inspector-width": `${width.width}px` } as CSSProperties}
    >
      {children}
      <SheetClose asChild>
        <Button
          type="button"
          variant="ghost"
          size={closeLabel ? "sm" : "icon-sm"}
          className="absolute top-3 right-3"
          aria-label={closeLabel ?? "詳細を閉じる"}
          title={closeLabel ?? "詳細を閉じる"}
        >
          {closeLabel ?? <XIcon aria-hidden="true" />}
        </Button>
      </SheetClose>
      <CommentPaneResizeHandle
        {...width}
        pane={id}
        label="詳細ペインの幅"
        bounds={inspectorWidths}
        className="hidden lg:block"
      />
    </SheetContent>
  );
}
