"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { demoViewPrefix } from "@/lib/demo/session";
import {
  getTenantSelectionSnapshot,
  subscribeTenantSelection,
} from "@/lib/api/tenant-context";

const ignoreSubscription = () => () => {};
const emptySnapshot = () => undefined;
const changed = "syncnesto-screen-view-preference";

export type ViewScope = number | "organization" | "system";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useProjectViewKey(
  projectId: ViewScope,
  field: string,
  tenantScoped = true,
) {
  const { user } = useAuth();
  const demoId = user?.demo?.id;
  const scoped =
    tenantScoped || Boolean(demoId) || typeof projectId === "string";
  const withTenant = scoped && projectId !== "system";
  const tenantId = useSyncExternalStore(
    withTenant ? subscribeTenantSelection : ignoreSubscription,
    withTenant ? getTenantSelectionSnapshot : emptySnapshot,
    emptySnapshot,
  );
  const legacyKey =
    !demoId && user?.id && typeof projectId === "number" && projectId
      ? `syncnesto:screen-view:v1:${user.id}:${projectId}:${field}`
      : "";
  const prefix = demoId
    ? demoViewPrefix(demoId)
    : "syncnesto:project-view:v2:normal:";
  // System administration lists belong to the signed-in operator, even
  // when they have no membership. Project lists need a selected tenant.
  const owner = projectId === "system" ? "global" : tenantId;
  const key = !scoped
    ? legacyKey
    : user?.id && projectId && owner != null
      ? `${prefix}${user.id}:${owner}:${projectId}:${field}`
      : "";
  return {
    key,
    previousKey: scoped ? legacyKey : "",
    sessionOnly: Boolean(demoId),
  };
}

export function useProjectViewPreference<T extends boolean | number | string>(
  projectId: ViewScope,
  field: string,
  defaultValue: T,
  tenantScoped = false,
) {
  const { key, previousKey, sessionOnly } = useProjectViewKey(
    projectId,
    field,
    tenantScoped,
  );
  const getValue = useCallback(() => {
    if (!key) return defaultValue;
    try {
      const storage = sessionOnly ? sessionStorage : localStorage;
      const raw =
        storage.getItem(key) ??
        (previousKey ? storage.getItem(previousKey) : null);
      if (raw === null) return defaultValue;
      const value = JSON.parse(raw) as T;
      return typeof value === typeof defaultValue &&
        (typeof value !== "number" || Number.isFinite(value))
        ? value
        : defaultValue;
    } catch {
      return defaultValue;
    }
  }, [defaultValue, key, previousKey, sessionOnly]);
  const value = useSyncExternalStore(subscribe, getValue, () => defaultValue);
  const save = useCallback(
    (next: T | ((value: T) => T)) => {
      if (!key) return;
      try {
        const storage = sessionOnly ? sessionStorage : localStorage;
        storage.setItem(
          key,
          JSON.stringify(typeof next === "function" ? next(getValue()) : next),
        );
        window.dispatchEvent(new Event(changed));
      } catch {
        // Storage may be disabled for this browser profile.
      }
    },
    [getValue, key, sessionOnly],
  );
  return [value, save] as const;
}
