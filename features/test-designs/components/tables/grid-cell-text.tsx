"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function GridCellText({
  value,
  label,
  onExpand,
}: {
  value: string;
  label: string;
  onExpand: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // 文字倍率・フォント・列幅で実際の折り返し位置は変わる。
    const observer = new ResizeObserver(() => {
      setClipped(
        node.scrollHeight > node.clientHeight ||
          node.scrollWidth > node.clientWidth,
      );
    });
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <span
        ref={box}
        className="block h-full overflow-hidden [overflow-wrap:anywhere]"
      >
        <span className="block">{value}</span>
      </span>
      {clipped && (
        <Button
          type="button"
          data-expand-cell=""
          size="xs"
          variant="outline"
          className="absolute right-0.5 bottom-0.5 max-h-[calc(100%-4px)] max-w-[calc(100%-4px)] bg-popover px-1.5 text-popover-foreground dark:bg-popover"
          aria-label={`${label}の全文を表示`}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="全文を表示（Ctrl/⌘＋Enter）"
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onExpand();
          }}
        >
          全文
        </Button>
      )}
    </>
  );
}

export function GridCellTextDialog({
  label,
  value,
  onClose,
  restoreFocus,
}: {
  label: string;
  value: string;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[85dvh] flex-col sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <DialogTitle className="pr-8 [overflow-wrap:anywhere]">
          {label}
        </DialogTitle>
        <div
          role="region"
          aria-label="セルの全文"
          tabIndex={0}
          className="min-h-0 overflow-auto overscroll-contain rounded-sm p-1 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-ring"
        >
          {value}
        </div>
      </DialogContent>
    </Dialog>
  );
}
