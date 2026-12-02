"use client";

import { useCallback, useSyncExternalStore, type PointerEvent } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";

const changed = "syncnesto-screen-view-preference";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useScreenViewPreference<T extends boolean | number | string>(
  projectId: number,
  field: string,
  defaultValue: T,
) {
  const { user } = useAuth();
  const key =
    user?.id && projectId
      ? `syncnesto:screen-view:v1:${user.id}:${projectId}:${field}`
      : "";
  const getValue = useCallback(() => {
    if (!key) return defaultValue;
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return defaultValue;
      const value = JSON.parse(raw) as T;
      return typeof value === typeof defaultValue &&
        (typeof value !== "number" || Number.isFinite(value))
        ? value
        : defaultValue;
    } catch {
      return defaultValue;
    }
  }, [defaultValue, key]);
  const value = useSyncExternalStore(subscribe, getValue, () => defaultValue);
  const save = useCallback(
    (next: T | ((value: T) => T)) => {
      if (!key) return;
      try {
        localStorage.setItem(
          key,
          JSON.stringify(typeof next === "function" ? next(getValue()) : next),
        );
        window.dispatchEvent(new Event(changed));
      } catch {
        // Storage may be disabled for this browser profile.
      }
    },
    [getValue, key],
  );
  return [value, save] as const;
}

export function useScreenPaneWidth(
  projectId: number,
  field: string,
  defaultWidth: number,
) {
  const [width, setWidth] = useScreenViewPreference(
    projectId,
    field,
    defaultWidth,
  );
  const saveResize = (event: PointerEvent<HTMLElement>) => {
    const changedWidth = parseInt(event.currentTarget.style.width, 10);
    if (changedWidth >= 150 && changedWidth <= 720 && changedWidth !== width)
      setWidth(changedWidth);
  };
  return { width, saveResize, setWidth };
}
