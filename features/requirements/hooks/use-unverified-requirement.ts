"use client";

import { useState, useSyncExternalStore } from "react";
import { getApiTenant } from "@/lib/api/tenant-context";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import {
  readStoredDraft,
  writeStoredDraft,
  removeStoredDraft,
} from "@/lib/draft/draft-storage";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

// Only the name needed for a read-only lookup, never a request to replay.
export function useUnverifiedRequirement(
  userId: number | undefined,
  draftScope?: string,
) {
  const session = userId ? getDraftSession(userId) : null;
  const tenant = getApiTenant();
  const scope = draftScope && draftScope + ":unverified";
  const key = JSON.stringify([userId, tenant, session, scope]);
  const [pending, setPending] = useState<{
    key: string;
    title: string | null;
  } | null>(null);
  const current = pending?.key === key ? pending.title : null;
  const [storageError, setStorageError] = useState(false);
  function read() {
    if (!scope || !userId || getApiTenant() !== tenant) return null;
    try {
      const title = readStoredDraft<{ title: string }>(
        userId,
        scope,
        1,
        session,
      )?.values?.title;
      return typeof title === "string" && title ? title : null;
    } catch {
      return null;
    }
  }
  const stored = useSyncExternalStore(subscribe, read, () => null);
  function record(title: string | null) {
    if (
      !scope ||
      !userId ||
      getApiTenant() !== tenant ||
      !isCurrentDraftSession(userId, session)
    )
      return;
    // Same-tab storage changes do not dispatch a storage event. Refresh the snapshot even after a reload.
    setPending({ key, title });
    try {
      if (title) writeStoredDraft(userId, scope, { title }, 1, session);
      else if (read() === (current ?? stored))
        removeStoredDraft(userId, scope, session);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return { title: current ?? stored, record, storageError };
}
