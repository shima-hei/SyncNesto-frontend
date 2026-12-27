"use client";

import { type ReactNode, useEffect, useRef } from "react";

function focusedControl(root: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || root.contains(active)) return null;
  const popup = active.closest<HTMLElement>('[role="dialog"][id]');
  // ポータル内の列設定を操作中は、元のボタンを基準にする。
  if (popup && !popup.contains(root)) {
    return document.querySelector<HTMLElement>(
      `[aria-expanded="true"][aria-controls="${CSS.escape(popup.id)}"]`,
    );
  }
  return active;
}

// 遅れて本文が展開されても、後続の操作対象をポインターやフォーカスから離さない。
export function SnapshotBoundary({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const snapshot = root.current;
    if (!snapshot || typeof ResizeObserver === "undefined") return;
    let height = snapshot.getBoundingClientRect().height;
    const observer = new ResizeObserver(() => {
      const rect = snapshot.getBoundingClientRect();
      const growth = rect.height - height;
      height = rect.height;
      if (growth <= 0) return;
      const target = focusedControl(snapshot);
      if (
        !target ||
        snapshot.contains(target) ||
        snapshot.closest("main, [role=dialog]") !==
          target.closest("main, [role=dialog]") ||
        !(
          snapshot.compareDocumentPosition(target) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      )
        return;
      const { top, bottom } = target.getBoundingClientRect();
      if (
        top < rect.bottom ||
        top - growth >= window.innerHeight ||
        bottom - growth <= 0
      )
        return;
      if (snapshot.closest('[role="dialog"]')) {
        if (top >= window.innerHeight)
          target.scrollIntoView({ block: "center", inline: "nearest" });
      } else {
        window.scrollBy({ top: growth, behavior: "instant" });
      }
    });
    observer.observe(snapshot);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={root} className="flex min-w-0 flex-col gap-5">
      {children}
    </div>
  );
}
