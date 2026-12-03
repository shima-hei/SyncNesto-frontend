"use client";

import { useCallback, useSyncExternalStore } from "react";

export type SidebarPreference = "pinned" | "compact";
export const sidebarWidths = { min: 200, default: 232, max: 320 };
export const peekDelays = { open: 200, close: 220 };

export function clampSidebarWidth(width: number) {
  return Number.isFinite(width)
    ? Math.max(
        sidebarWidths.min,
        Math.min(sidebarWidths.max, Math.round(width)),
      )
    : sidebarWidths.default;
}

const preferenceEvent = "syncnesto:context-sidebar";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(preferenceEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(preferenceEvent, listener);
  };
}

export function useSidebarPreference(
  scope: string,
  previousMode?: SidebarPreference,
  previousWidth?: number,
) {
  const key = scope && `${preferenceEvent}:v1:${scope}`;
  const getSnapshot = useCallback(() => {
    try {
      return key ? (localStorage.getItem(key) ?? "") : "";
    } catch {
      return "";
    }
  }, [key]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => "");
  const [mode, width] = snapshot.split(":");
  return {
    mode: mode === "pinned" || mode === "compact" ? mode : previousMode,
    width: clampSidebarWidth(
      Number(width || previousWidth || sidebarWidths.default),
    ),
    save(nextMode: SidebarPreference, nextWidth: number) {
      if (!key) return;
      try {
        localStorage.setItem(
          key,
          `${nextMode}:${clampSidebarWidth(nextWidth)}`,
        );
        window.dispatchEvent(new Event(preferenceEvent));
      } catch {
        // Preferences are optional when storage is unavailable.
      }
    },
  };
}

export function sidebarMode(
  narrow: boolean,
  wide: boolean,
  preference: SidebarPreference | undefined,
) {
  return narrow ? "narrow" : (preference ?? (wide ? "pinned" : "compact"));
}

export function createPeekTimer() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    cancel() {
      clearTimeout(timer);
      timer = undefined;
    },
    after(delay: number, callback: () => void) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        callback();
      }, delay);
    },
  };
}
