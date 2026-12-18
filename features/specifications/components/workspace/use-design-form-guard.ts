"use client";

import { useCallback, useEffect, type RefObject } from "react";
import { sameTabLink } from "@/components/shared/navigation/same-tab-link";

export function useDesignFormGuard({
  dirty,
  busy: busyRef,
  pending,
  message,
  guardRef,
}: {
  dirty: boolean;
  busy: RefObject<boolean>;
  pending: boolean;
  message: string;
  guardRef?: RefObject<(() => boolean) | null>;
}) {
  const allow = useCallback(
    () => !busyRef.current && !pending && (!dirty || window.confirm(message)),
    [busyRef, dirty, message, pending],
  );
  useEffect(() => {
    if (!guardRef) return;
    guardRef.current = allow;
    return () => {
      if (guardRef.current === allow) guardRef.current = null;
    };
  }, [allow, guardRef]);

  useEffect(() => {
    if (!dirty && !pending) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    const traverse = (event: NavigateEvent) => {
      if (
        event.navigationType === "traverse" &&
        event.destination.sameDocument &&
        event.cancelable &&
        !allow()
      )
        event.preventDefault();
    };
    const leave = (event: MouseEvent) => {
      const target = sameTabLink(event);
      if (!target || target.destination.origin !== window.location.origin)
        return;
      // The design workspace checks its own links and view switches, including
      // inline edits. Only intercept links out of the workspace here.
      if (target.local || target.link.closest("[data-design-workspace]"))
        return;
      if (allow()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", leave, true);
    window.navigation?.addEventListener("navigate", traverse);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("click", leave, true);
      window.navigation?.removeEventListener("navigate", traverse);
      window.removeEventListener("beforeunload", unload);
    };
  }, [allow, dirty, pending]);
  return allow;
}
