"use client";

import { useCallback, useEffect, type RefObject } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { getApiTenant } from "@/lib/api/tenant-context";

// A returned link can move as the preceding tables finish loading.
// Stop following layout changes as soon as the user takes over.
function keepReturnLinkVisible(link: HTMLAnchorElement) {
  const region = link.closest("[data-return-focus-region]");
  if (!region || document.activeElement !== link) return;
  const controller = new AbortController();
  const observer = new ResizeObserver(() => {
    if (document.activeElement !== link) return;
    const bounds = link.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      link.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
  const stop = () => {
    observer.disconnect();
    controller.abort();
  };
  const options = { capture: true, passive: true, signal: controller.signal };
  link.addEventListener("blur", stop, options);
  for (const type of ["wheel", "pointerdown", "touchstart", "keydown"])
    document.addEventListener(type, stop, options);
  observer.observe(region);
  return stop;
}

// A nested list may need to open its parent dialog before focusing the row.
export function useListReturnKey(scope: string) {
  const { user } = useAuth();
  const userId = user?.id;
  return useCallback(
    (consume = false) => {
      const state = window.history.state;
      const saved = state?.listReturnFocus;
      if (!userId || saved?.scope !== scope) return;
      const matches =
        saved.userId === userId && saved.tenant === getApiTenant();
      if (consume || !matches)
        window.history.replaceState({ ...state, listReturnFocus: null }, "");
      if (matches && typeof saved.key === "string") return saved.key as string;
    },
    [scope, userId],
  );
}

// Remember only a row identifier on the originating history entry. Never fetch a
// missing row or restore selection from a different account or organization.
export function useListReturnFocus(
  root: RefObject<HTMLElement | null>,
  scope: string,
  ready: boolean,
  anchorPrefix?: string,
) {
  const { user } = useAuth();
  const userId = user?.id;
  const readKey = useListReturnKey(scope);
  useEffect(() => {
    if (!ready || !userId || !root.current) return;
    const saved = window.history.state?.listReturnFocus;
    const savedKey = readKey(true);
    if (saved && !savedKey) return;
    // An explicit return link can arrive in a new tab without a previous
    // history entry. Only match anchors already rendered inside this list.
    const hash = window.location.hash.slice(1);
    const key =
      savedKey ?? (anchorPrefix && hash.startsWith(anchorPrefix) ? hash : null);
    if (!key) return;
    // The user may already be typing in a filter while the list refetches.
    const active = document.activeElement;
    const panel = root.current.closest('aside,[role="dialog"]');
    const onInitialControl =
      active?.hasAttribute("data-return-focus-default") &&
      panel?.contains(active);
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      !onInitialControl &&
      active !== root.current.closest('[role="dialog"]')
    )
      return;
    const links =
      root.current instanceof HTMLAnchorElement
        ? [root.current]
        : Array.from(
            root.current.querySelectorAll<HTMLAnchorElement>(
              "a[data-list-return]",
            ),
          );
    const link = links.find((item) => item.dataset.listReturn === key);
    if (!link) return;
    const details = link.closest("details");
    if (details && !details.open) details.open = true;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: "nearest", inline: "nearest" });
    return keepReturnLinkVisible(link);
  }, [ready, root, readKey, userId, anchorPrefix]);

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
