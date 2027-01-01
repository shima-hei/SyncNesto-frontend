"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shouldCloseOutline } from "../../../lib/document-preview-navigation";

export function useDocumentOutline(
  inlineWidthRem: number,
  editingOutline = false,
) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [compact, setCompact] = useState(true);
  const [temporaryOpen, setTemporaryOpen] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(true);
  const open = compact ? temporaryOpen : inlineOpen;
  const setOpen = compact ? setTemporaryOpen : setInlineOpen;

  // サイドバーの開閉や文字拡大を含め、本文のコンテナと同じ幅で切り替える。
  const containerRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const observer = new ResizeObserver(([entry]) => {
        const rem = parseFloat(
          getComputedStyle(document.documentElement).fontSize,
        );
        setCompact(entry.contentRect.width < inlineWidthRem * rem);
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [inlineWidthRem],
  );

  function onKeyDown(event: KeyboardEvent) {
    if (
      compact &&
      open &&
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      setTemporaryOpen(false);
      trigger.current?.focus();
    }
  }

  function onClick(event: MouseEvent<HTMLElement>) {
    if (
      !(event.target instanceof Element) ||
      !shouldCloseOutline(event, { compact, editingOutline })
    )
      return;
    const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (link && document.getElementById(link.hash.slice(1))) {
      setTemporaryOpen(false);
    }
  }

  const toggle = (
    <Button
      ref={trigger}
      type="button"
      size="sm"
      variant="ghost"
      aria-expanded={open}
      aria-controls={id}
      onClick={() => setOpen(!open)}
      onKeyDown={onKeyDown}
    >
      <ChevronDownIcon
        data-icon="inline-start"
        className={open ? undefined : "-rotate-90"}
      />
      目次
    </Button>
  );

  return {
    containerRef,
    compact,
    open,
    toggle,
    navProps: { id, hidden: !open, onKeyDown, onClick },
  };
}
