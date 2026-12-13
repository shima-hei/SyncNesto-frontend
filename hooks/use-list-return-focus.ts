"use client";

import { useEffect, type RefObject } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { getApiTenant } from "@/lib/api/tenant-context";

// Remember only a row identifier on the originating history entry. Never fetch a
// missing row or restore selection from a different account or organization.
export function useListReturnFocus(
  root: RefObject<HTMLElement | null>,
  scope: string,
  ready: boolean,
) {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (!ready || !userId || !root.current) return;
    const state = window.history.state;
    const saved = state?.listReturnFocus;
    if (!saved || saved.scope !== scope) return;
    window.history.replaceState({ ...state, listReturnFocus: null }, "");
    if (saved.userId !== userId || saved.tenant !== getApiTenant()) return;
    // The user may already be typing in a filter while the list refetches.
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement
    )
      return;
    const link = Array.from(
      root.current.querySelectorAll<HTMLAnchorElement>("a[data-list-return]"),
    ).find((item) => item.dataset.listReturn === saved.key);
    if (!link) return;
    const details = link.closest("details");
    if (details && !details.open) details.open = true;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [ready, root, scope, userId]);

  return (key: string) => {
    if (!userId) return;
    window.history.replaceState(
      {
        ...window.history.state,
        listReturnFocus: { scope, userId, tenant: getApiTenant(), key },
      },
      "",
    );
  };
}
