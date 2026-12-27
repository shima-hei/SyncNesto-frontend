"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StickyFormActions({
  children,
  className,
  sticky = true,
}: {
  children: ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const actions = ref.current;
    const form = actions?.closest("form");
    if (!sticky || !actions || !form) return;

    // Tab can leave a field behind the actions even though it is in the
    // scrollport. Check after native focus scrolling and after buttons wrap.
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (
          !(field instanceof HTMLElement) ||
          !form.contains(field) ||
          actions.contains(field)
        )
          return;
        const rect = field.getBoundingClientRect();
        const bar = actions.getBoundingClientRect();
        if (
          bar.height &&
          rect.height &&
          rect.bottom > bar.top - 8 &&
          rect.top > 0
        ) {
          field.scrollIntoView({
            block: "center",
            inline: "nearest",
            behavior: "instant",
          });
        }
      });
    };
    const resize = new ResizeObserver(reveal);
    resize.observe(actions);
    form.addEventListener("focusin", reveal);
    return () => {
      resize.disconnect();
      form.removeEventListener("focusin", reveal);
      cancelAnimationFrame(frame);
    };
  }, [sticky]);

  return (
    <div
      ref={ref}
      className={cn(sticky && "sticky bottom-0 z-10 bg-background", className)}
    >
      {children}
    </div>
  );
}
