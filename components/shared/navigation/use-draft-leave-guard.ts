"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { sameTabLink } from "./same-tab-link";

export function useDraftLeaveGuard(
  dirty: boolean,
  description: string,
  pending = false,
) {
  const router = useRouter();
  const saved = useRef(false);
  const [destination, setDestination] = useState<URL | null>(null);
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
      const target = sameTabLink(event);
      if (!target) return;
      const { destination: next, local } = target;
      if (local && next.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      if (!pending) setDestination(next);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty, pending]);
  return {
    markSaved,
    destination,
    dialogProps: {
      open: destination !== null,
      onOpenChange: (open: boolean) => {
        if (!open) setDestination(null);
      },
      title: "入力中の内容があります",
      description,
      isPending: pending,
      confirmLabel: "入力を破棄して移動",
      cancelLabel: "入力を続ける",
      destructive: true,
      onConfirm: () => {
        if (!destination || pending) return;
        saved.current = true;
        if (destination.origin === window.location.origin)
          router.push(
            destination.pathname + destination.search + destination.hash,
          );
        else window.location.assign(destination.href);
        setDestination(null);
      },
    },
  };
}
