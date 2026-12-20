"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { demoViewPrefix } from "@/lib/demo/session";
import {
  getTenantSelectionSnapshot,
  subscribeTenantSelection,
} from "@/lib/api/tenant-context";

const ignoreSubscription = () => () => {};
const emptySnapshot = () => undefined;
const changed = "syncnesto-screen-view-preference";

export type ViewScope =
  | number
  | "organization"
  | "system"
  | "transient"
  | { snapshot: string }
  | { projectId: number; variant: string };

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useProjectViewKey(
  scope: ViewScope,
  field: string,
  tenantScoped = true,
) {
  const variant =
    typeof scope === "object" && "variant" in scope ? scope.variant : null;
  const projectId =
    typeof scope === "object" && "projectId" in scope ? scope.projectId : scope;
  const { user } = useAuth();
  const demoId = user?.demo?.id;
  const scoped =
    tenantScoped ||
    variant !== null ||
    Boolean(demoId) ||
    typeof projectId === "string";
  const withTenant =
    scoped &&
    typeof projectId !== "object" &&
    projectId !== "system" &&
    projectId !== "transient";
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
  if (typeof projectId === "object") {
    // 固定版の識別子は本人・許可された表示に限定したダイジェスト。旧設定は引き継がない。
    return {
      key:
        user?.id && /^[a-f0-9]{64}$/.test(projectId.snapshot)
          ? `${prefix}snapshot:${projectId.snapshot}:${field}`
          : "",
      previousKey: "",
      sessionOnly: true,
    };
  }
  // System administration lists belong to the signed-in operator, even
  // when they have no membership. Project lists need a selected tenant.
  const owner = projectId === "system" ? "global" : tenantId;
  const key = !scoped
    ? legacyKey
    : user?.id && projectId && projectId !== "transient" && owner != null
      ? `${prefix}${user.id}:${owner}:${projectId}:${field}`
      : "";
  // 分割前の設定は初期値としてのみ参照し、変更・リセットは選択中のビューに保存する。
  if (variant !== null) {
    return {
      key: key && variant ? `${key}:view:${variant}` : "",
      previousKey: key,
      sessionOnly: Boolean(demoId),
    };
  }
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
  // 公開資料の表示調整は、その表を閉じたときに破棄する。
  const [temporary, setTemporary] = useState<{ field: string; value: T }>();
  const save = useCallback(
    (next: T | ((value: T) => T)) => {
      if (projectId === "transient") {
        setTemporary((current) => ({
          field,
          value:
            typeof next === "function"
              ? next(current?.field === field ? current.value : defaultValue)
              : next,
        }));
        return;
      }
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
    [getValue, key, sessionOnly, projectId, field, defaultValue],
  );
  return [
    projectId === "transient" && temporary?.field === field
      ? temporary.value
      : value,
    save,
  ] as const;
}
