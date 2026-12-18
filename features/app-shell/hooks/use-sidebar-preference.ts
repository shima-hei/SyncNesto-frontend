"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { demoViewPrefix } from "@/lib/demo/session";

const sidebarPreferenceChanged = "syncnesto:sidebar-preference-changed";

function subscribeSidebarPreference(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(sidebarPreferenceChanged, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(sidebarPreferenceChanged, callback);
  };
}

export function useSidebarPreference() {
  const { user } = useAuth();
  const demoId = user?.demo?.id;
  const prefix = demoId ? demoViewPrefix(demoId) : "syncnesto:";
  const key = user ? `${prefix}sidebar:v1:${user.id}` : null;
  const readExpanded = useCallback(() => {
    if (!key) return true;
    try {
      const storage = demoId ? window.sessionStorage : window.localStorage;
      return storage.getItem(key) !== "collapsed";
    } catch {
      return true;
    }
  }, [demoId, key]);
  const stored = useSyncExternalStore(
    subscribeSidebarPreference,
    readExpanded,
    () => true,
  );
  const [temporary, setTemporary] = useState<{
    key: string | null;
    expanded: boolean;
  }>();
  const expanded = temporary?.key === key ? temporary.expanded : stored;

  function toggleSidebar() {
    const next = !expanded;
    if (key) {
      try {
        const storage = demoId ? window.sessionStorage : window.localStorage;
        storage.setItem(key, next ? "expanded" : "collapsed");
        setTemporary(undefined);
        window.dispatchEvent(new Event(sidebarPreferenceChanged));
        return;
      } catch {
        // ストレージが使えない場合も、現在の利用者だけに切り替えを反映する。
      }
    }
    setTemporary({ key, expanded: next });
  }

  return { expanded, toggleSidebar };
}
