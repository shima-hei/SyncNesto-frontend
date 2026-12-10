"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  readDemoDraft,
  removeDemoDraft,
  writeDemoDraft,
} from "@/lib/demo/session";
import type { SheetDrafts } from "../lib/estimate-worksheet";

const changed = "syncnesto:worksheet-save-attempt";

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}

function read(key: string) {
  if (!key) return null;
  try {
    return key.startsWith("demo:")
      ? readDemoDraft<string>(key)
      : sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useWorksheetSaveAttempt(projectId: number) {
  const { user } = useAuth();
  const key = user
    ? `${user.demo ? `demo:${user.demo.id}` : "syncnesto"}:worksheet-save:v1:${user.id}:${projectId}`
    : "";
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const stored = useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as SheetDrafts) : null;
    } catch {
      return null;
    }
  }, [raw]);
  const [inMemory, setInMemory] = useState<{
    key: string;
    drafts: SheetDrafts | null;
  }>();

  function remember(drafts: SheetDrafts | null) {
    try {
      if (!key) {
        setInMemory({ key, drafts });
        return;
      }
      if (key.startsWith("demo:")) {
        if (drafts) writeDemoDraft(key, JSON.stringify(drafts));
        else removeDemoDraft(key);
      } else if (drafts) {
        sessionStorage.setItem(key, JSON.stringify(drafts));
      } else {
        sessionStorage.removeItem(key);
      }
      setInMemory(undefined);
      window.dispatchEvent(new Event(changed));
    } catch {
      // Keep the open editor recoverable when browser storage is unavailable.
      setInMemory({ key, drafts });
    }
  }

  return {
    attempt: inMemory?.key === key ? inMemory.drafts : stored,
    remember,
    actorId: user?.id,
  };
}
