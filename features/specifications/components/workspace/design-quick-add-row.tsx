"use client";

import type { KeyboardEvent, ReactNode, Ref } from "react";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DesignQuickAddRow({
  open,
  label,
  columns,
  triggerRef,
  onOpen,
  onKeyDown,
  children,
}: {
  open: boolean;
  label: string;
  columns: number;
  triggerRef?: Ref<HTMLButtonElement>;
  onOpen: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTableSectionElement>) => void;
  children?: ReactNode;
}) {
  return (
    <tfoot
      data-design-quick-add=""
      className="sticky bottom-0 z-[3] bg-muted"
      onKeyDown={onKeyDown}
    >
      {open ? (
        children
      ) : (
        <tr className="h-9" data-screen-quick-collapsed="">
          <td colSpan={columns} className="border-t px-1">
            <Button
              ref={triggerRef}
              type="button"
              variant="ghost"
              size="sm"
              className="sticky left-1 text-muted-foreground"
              onClick={onOpen}
            >
              <PlusIcon /> {label}
            </Button>
          </td>
        </tr>
      )}
    </tfoot>
  );
}
