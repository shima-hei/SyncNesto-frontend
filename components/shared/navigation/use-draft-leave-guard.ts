"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { draftTraversal } from "./draft-traversal";
import { sameTabLink } from "./same-tab-link";

type LeaveTarget = { url: URL; entryKey?: string };

export function useDraftLeaveGuard(
  dirty: boolean,
  description: string,
  pending = false,
) {
  const router = useRouter();
  const saved = useRef(false);
  const [target, setTarget] = useState<LeaveTarget | null>(null);
  const approval = useRef({});
  const destination = target?.url ?? null;
  const markSaved = useCallback(() => {
    saved.current = true;
  }, []);
  useEffect(() => {
    if (!dirty && !pending) {
      saved.current = false;
      return;
    }
    const unload = (event: BeforeUnloadEvent) => {
      if (!saved.current) event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      if (saved.current) return;
      const link = sameTabLink(event);
      if (!link) return;
      const { destination: next, local } = link;
      if (local && next.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      if (!pending) setTarget({ url: next });
    };
    const traverse = (event: NavigateEvent) => {
      if (saved.current) return;
      const next = draftTraversal(event, window.location, approval.current);
      if (!next) return;
      event.preventDefault();
      if (!pending) setTarget(next);
    };
    window.addEventListener("beforeunload", unload);
    window.navigation?.addEventListener("navigate", traverse);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.navigation?.removeEventListener("navigate", traverse);
      document.removeEventListener("click", click, true);
    };
  }, [dirty, pending]);
  return {
    markSaved,
    destination,
    dialogProps: {
      open: destination !== null,
      onOpenChange: (open: boolean) => {
        if (!open) setTarget(null);
      },
      title: "入力中の内容があります",
      description,
      isPending: pending,
      confirmLabel: "入力を破棄して移動",
      cancelLabel: "入力を続ける",
      destructive: true,
      onConfirm: () => {
        if (!destination || pending) return;
        setTarget(null);
        if (target?.entryKey) {
          // 元の履歴項目へ移動し、進む先や一覧の復帰情報を残す。
          window.navigation.traverseTo(target.entryKey, {
            info: approval.current,
          });
          return;
        }
        saved.current = true;
        if (destination.origin === window.location.origin)
          router.push(
            destination.pathname + destination.search + destination.hash,
          );
        else window.location.assign(destination.href);
      },
    },
  };
}
