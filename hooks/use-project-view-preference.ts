"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  getTenantSelectionSnapshot,
  subscribeTenantSelection,
} from "@/lib/api/tenant-context";

const ignoreSubscription = () => () => {};
const emptySnapshot = () => undefined;
const changed = "syncnesto-screen-view-preference";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useProjectViewPreference<T extends boolean | number | string>(
  projectId: number,
  field: string,
  defaultValue: T,
  tenantScoped = false,
) {
  const { user } = useAuth();
  const tenantId = useSyncExternalStore(
    tenantScoped ? subscribeTenantSelection : ignoreSubscription,
    tenantScoped ? getTenantSelectionSnapshot : emptySnapshot,
    emptySnapshot,
  );
  const legacyKey =
    user?.id && projectId
      ? `syncnesto:screen-view:v1:${user.id}:${projectId}:${field}`
      : "";
  const key = !tenantScoped
    ? legacyKey
    : user?.id && projectId && tenantId != null
      ? `syncnesto:project-view:v2:${user.demo?.id ?? "normal"}:${user.id}:${tenantId}:${projectId}:${field}`
      : "";
  // 既存の案件別設定を通常の利用者の初期値に引き継ぐ。
  const previousKey = tenantScoped && !user?.demo ? legacyKey : "";
  const getValue = useCallback(() => {
    if (!key) return defaultValue;
    try {
      const raw =
        localStorage.getItem(key) ??
        (previousKey ? localStorage.getItem(previousKey) : null);
      if (raw === null) return defaultValue;
      const value = JSON.parse(raw) as T;
      return typeof value === typeof defaultValue &&
        (typeof value !== "number" || Number.isFinite(value))
        ? value
        : defaultValue;
    } catch {
      return defaultValue;
    }
  }, [defaultValue, key, previousKey]);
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
